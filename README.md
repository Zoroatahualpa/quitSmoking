# SmokeFree

App para dejar de fumar de forma gradual, hecha con React + Vite + Tailwind y empaquetada
como app Android con Capacitor.

- **Plan gradual:** la meta diaria baja en línea recta hasta 0 en el plazo que elijas (1, 3, 6 o 12 meses).
- **Temporizador:** cuenta atrás hasta el siguiente cigarrillo permitido y aviso del sistema cuando termina (también con la app cerrada).
- **Ahorro:** se calcula según cuánto aguantas comparado con tu ritmo de antes.
- **Cuenta en la nube:** Firebase Auth + Firestore, con caché en el teléfono (funciona sin internet y sincroniza después).
- **Coach IA (opcional):** un mensaje corto con Gemini después de cada registro. Sin clave usa mensajes locales.

## Estructura

```
index.html · package.json · capacitor.config.ts · vite.config.ts · tsconfig.json
firestore.rules · firebase.json · .env.example
android/                      proyecto Android (Capacitor)
src/
├── main.tsx · App.tsx · index.css · types.ts
├── screens/   AuthScreen.tsx · Onboarding.tsx
├── hooks/     useSmokeFree.ts (estado central) · useNow · useOnline · useTheme
└── lib/
    ├── plan.ts            lógica del plan: fechas locales, meta, intervalos, ahorro
    ├── firebase.ts        Auth y Firestore
    ├── gemini.ts          Coach IA (el modelo se cambia desde .env)
    ├── notifications.ts   aviso de fin de espera
    └── parsers.ts         valida lo que llega de Firestore
```

## Requisitos

- **Node.js 20.19 o superior** (o 22.12+). `node -v` para comprobarlo.
- Para el APK: **Android Studio** (incluye el SDK) y **JDK 17**.
  Esta versión de Gradle (8.2.1) no funciona con Java 21: en Android Studio ve a
  *Settings ▸ Build, Execution, Deployment ▸ Build Tools ▸ Gradle ▸ Gradle JDK* y elige JDK 17.

## 1. Instalar y probar en el navegador

```bash
npm ci
npm test          # pruebas de la lógica del plan y de Gemini
npm run dev       # http://localhost:3000
```

En el navegador funciona todo menos los avisos del sistema. Antes de iniciar sesión necesitas el paso 2.

## 2. Conectar Firebase

La app usa el **SDK web** de Firebase dentro de la app: no necesita `google-services.json` ni
nada nativo de Firebase. Toda la configuración sale del archivo `.env`.

1. Entra a <https://console.firebase.google.com> y abre tu proyecto (o crea uno).
2. **Configuración del proyecto** (⚙) ▸ **General** ▸ **Tus apps** ▸ icono web **`</>`** ▸ ponle un nombre ▸ **Registrar app**.
   Copia los valores de `firebaseConfig`. (Tiene que ser una app **Web**, no la de Android.)
3. **Compilación ▸ Authentication** ▸ **Comenzar** ▸ pestaña **Método de acceso** ▸ activa **Correo electrónico/contraseña**.
4. **Compilación ▸ Firestore Database** ▸ **Crear base de datos** (modo producción, la región más cercana).
5. En Firestore ▸ pestaña **Reglas**: pega el contenido de `firestore.rules` y pulsa **Publicar**.
   (Alternativa con la CLI: `npm i -g firebase-tools`, `firebase login`, `firebase use <tu-proyecto>`, `firebase deploy --only firestore:rules`.)
6. Crea tu `.env` y rellénalo:

   ```powershell
   Copy-Item .env.example .env      # Windows (PowerShell)
   ```
   ```bash
   cp .env.example .env             # Mac / Linux
   ```

   | Variable | De dónde sale |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | `apiKey` |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` |
   | `VITE_FIREBASE_APP_ID` | `appId` |

7. Reinicia `npm run dev`, crea una cuenta y completa el onboarding.
   Deberías ver en Firestore la colección `users` con tu documento.

> Vite copia los valores del `.env` **dentro de la app al compilar**. Si los cambias, vuelve a ejecutar `npm run cap:sync`.

## 3. Coach IA con Gemini (opcional) y cómo cambiar de modelo

1. Crea una clave en <https://aistudio.google.com/app/apikey> y pégala en `VITE_GEMINI_API_KEY`.
2. El modelo se define en `VITE_GEMINI_MODEL`. Si lo dejas vacío usa `gemini-3.5-flash-lite`.

**Para cambiar de modelo:**

1. Mira qué modelos puede usar tu clave (los nombres cambian con el tiempo; los modelos viejos se apagan).
   Lista oficial: <https://ai.google.dev/gemini-api/docs/models> · Retiros: <https://ai.google.dev/gemini-api/docs/deprecations>

   ```powershell
   $k = "TU_CLAVE"
   (Invoke-RestMethod "https://generativelanguage.googleapis.com/v1beta/models?key=$k").models | Select-Object name, supportedGenerationMethods
   ```
   ```bash
   curl "https://generativelanguage.googleapis.com/v1beta/models?key=TU_CLAVE"
   ```

   Sirve cualquier modelo que incluya `generateContent`. El nombre va **sin** el prefijo `models/`.

2. Pruébalo antes de compilar:

   ```powershell
   Invoke-RestMethod -Method Post -ContentType "application/json" `
     -Uri "https://generativelanguage.googleapis.com/v1beta/models/NOMBRE_DEL_MODELO:generateContent" `
     -Headers @{ "x-goog-api-key" = $k } `
     -Body '{"contents":[{"parts":[{"text":"Di hola en una frase"}]}]}' | ConvertTo-Json -Depth 8
   ```

3. Escribe el nombre en `.env` (`VITE_GEMINI_MODEL=nombre-del-modelo`), ejecuta `npm run cap:sync` y vuelve a instalar el APK.
4. Comprueba que funciona: si ves siempre frases parecidas, es el mensaje local. Conecta el teléfono y abre `chrome://inspect` (ver más abajo):
   la consola dice por qué falló (modelo inexistente, clave inválida, límite de uso…).

**Qué hace el código por ti:** manda la clave en un encabezado (no en la URL), sustituye tu nombre al final (a Google solo llega el marcador `{{nombre}}`),
usa un tope de 1024 tokens (el razonamiento de los modelos nuevos también cuenta) y, si un modelo no acepta el ajuste de razonamiento, reintenta sin él.

**Para usar otro proveedor** (no Gemini): solo se toca `src/lib/gemini.ts`. Reemplaza la función `callGemini` y respeta el contrato de
`generateMotivationalMessage`: devuelve siempre un texto y nunca lanza errores (si algo falla, devuelve `getFallbackMessage`).

**Privacidad y seguridad:** la clave de Gemini queda dentro del APK y se puede extraer. Para pruebas propias está bien: usa una clave exclusiva con
cuota baja. Antes de repartir la app a otras personas conviene mover esa llamada a un servidor (por ejemplo una Cloud Function).
En el nivel gratuito de la API, Google puede usar el contenido enviado para mejorar sus productos (revisa los términos vigentes).

## 4. Generar el APK y probarlo en tu teléfono

**Una sola vez en el teléfono:** *Ajustes ▸ Acerca del teléfono* ▸ toca 7 veces *Número de compilación* ▸ *Opciones de desarrollador* ▸ activa *Depuración por USB*.

### Opción A: Android Studio (la más fácil)

```bash
npm run cap:sync        # compila la web y la copia al proyecto Android
npm run cap:open        # abre Android Studio
```
En Android Studio espera a que termine *Gradle Sync* y usa **Build ▸ Build Bundle(s) / APK(s) ▸ Build APK(s)**.
El archivo queda en `android/app/build/outputs/apk/debug/app-debug.apk`.

### Opción B: directo al teléfono con cable

```bash
npm run cap:run         # compila, instala y abre la app en el dispositivo que elijas
```

### Opción C: terminal sin abrir Android Studio

```powershell
npm run cap:sync
cd android
.\gradlew.bat assembleDebug      # Mac / Linux: ./gradlew assembleDebug
```
(Necesita que el SDK esté instalado y un archivo `android/local.properties` con `sdk.dir=...`; Android Studio lo crea al abrir el proyecto una vez.)

### Instalar el APK

- **Con cable:** `adb install -r android\app\build\outputs\apk\debug\app-debug.apk`
  (`adb` está en `%LOCALAPPDATA%\Android\Sdk\platform-tools`).
- **Sin cable:** pasa el archivo al teléfono (USB, Drive, Telegram…), ábrelo y acepta *Instalar apps de origen desconocido* para esa app.
  Play Protect puede avisar que la app no está verificada: elige *Instalar de todos modos*.

### Ver errores de la app en el teléfono

Con el teléfono conectado por USB, abre `chrome://inspect/#devices` en Chrome del PC y pulsa **inspect** bajo SmokeFree.
(Eso lo permite `webContentsDebuggingEnabled: true` en `capacitor.config.ts`; ponlo en `false` antes de repartir la app.)

## 5. Lista de pruebas (QA) en el teléfono

Para que el temporizador sea rápido en las pruebas, crea el plan con **Despertar una hora antes de ahora y Dormir dentro de 2 horas**:
con 20 cigarrillos/día la espera entre cigarrillos queda en unos 6 minutos.

- [ ] Registrarse, cerrar la app por completo y volver a abrirla: sigues dentro de tu cuenta.
- [ ] Onboarding: nombre vacío, 0 cigarrillos, precio 0 y horarios imposibles muestran un aviso claro.
- [ ] *Desperté* pide permiso de notificaciones (Android 13 o superior) y empieza a contar.
- [ ] *Primer cigarrillo* inicia la cuenta atrás; aparece el mensaje del Coach.
- [ ] Con la app **cerrada**, llega el aviso cuando termina la espera (puede tardar unos minutos con ahorro de batería).
- [ ] *No pude esperar* queda como "Adelantado" y la siguiente espera es más larga.
- [ ] Al llegar a la meta del día, el botón cambia a "Fumé (fuera de la meta)".
- [ ] *Deshacer último* borra el registro y devuelve el ahorro.
- [ ] Modo avión: registra un cigarrillo, aparece "Sin conexión"; al volver internet se sincroniza (míralo en la consola de Firestore).
- [ ] Cerrar y abrir la app con la cuenta de siempre: la cuenta atrás sigue donde debe (no se reinicia).
- [ ] Modo oscuro se conserva al reabrir.
- [ ] Cambio de día: tras la madrugada (a la mitad de tu horario de sueño) el contador vuelve a 0 y pide *Desperté*.
- [ ] Con clave de Gemini: mensajes distintos cada vez; sin clave: mensajes locales.

Para repetir pruebas desde cero crea otra cuenta (por ejemplo `tucorreo+2@gmail.com`) o borra tu documento en Firestore ▸ `users`.

## Cómo funciona el plan

- **Día del plan:** usa la hora local del teléfono. El día cambia a la mitad de tu horario de sueño
  (con 23:00–07:00, a las 03:00), no a medianoche; así no se reinicia si te acuestas tarde.
- **Meta de hoy:** baja en línea recta desde tu consumo habitual hasta 0 al cumplirse el plazo (se redondea hacia arriba).
- **Espera entre cigarrillos:** minutos que faltan para dormir ÷ (cigarrillos que te quedan + 1).
  Si vas a tiempo equivale a repartir el día en partes iguales; si te adelantas o empiezas tarde, se reajusta sola.
- **Ahorro por cigarrillo:** cuántos cigarrillos habrías fumado con tu ritmo de antes durante lo que aguantaste, menos el que fumaste, por el precio de un cigarrillo.
- **Nada se guarda "a mano":** la cuenta atrás se reconstruye siempre desde los registros del día, por eso sobrevive a cerrar la app o cambiar de teléfono.

### Datos en Firestore

```
users/{uid}                  nombre, cigarettesPerDay, packPrice, cigarettesPerPack, sleepTime, wakeTime,
                             monthsToQuit, planStartDate, totalSavings, wakeUp {dayKey, at}
users/{uid}/logs/{id}        timestamp, dayKey, status (first | controlled | early | over), savings
```
Solo el dueño de la cuenta puede leer y escribir su información (`firestore.rules`).
No hace falta crear índices en Firestore.

## Problemas comunes

| Síntoma | Qué hacer |
|---|---|
| Pantalla "Falta configurar Firebase" | Crea el `.env` (paso 2) y vuelve a ejecutar `npm run cap:sync`. |
| "Firestore no permite leer tus datos" | Publica las reglas de `firestore.rules` (paso 2.5). |
| Login: "no está activado en Firebase" | Activa Correo/contraseña en Authentication ▸ Método de acceso. |
| Gradle: *Unsupported class file / Java version* | Selecciona JDK 17 como Gradle JDK (ver Requisitos). |
| Gradle: *SDK location not found* | Abre `android/` una vez en Android Studio, o crea `android/local.properties` con `sdk.dir=C:\\Users\\TU_USUARIO\\AppData\\Local\\Android\\Sdk`. |
| Estilos rotos en el teléfono | Actualiza *Android System WebView* y *Chrome* desde Play Store (Tailwind 4 necesita un WebView reciente). |
| No llegan avisos | Permite las notificaciones de SmokeFree y quita la restricción de batería de la app; Android puede retrasar el aviso unos minutos. |
| Cambié el `.env` y la app sigue igual | Ejecuta `npm run cap:sync` y reinstala el APK. |
| Los mensajes del Coach siempre se parecen | Es el mensaje local: revisa la clave y el modelo en `chrome://inspect` (sección 3). |

## Seguridad

- No subas `.env` (ya está en `.gitignore`). Los valores `VITE_*` terminan dentro del APK, así que cualquiera con el APK puede leerlos.
  En Firebase eso es lo esperado (la protección real son las reglas), pero conviene restringir la API key en Google Cloud Console ▸ APIs y servicios ▸ Credenciales.
- Las versiones anteriores del repositorio incluían archivos `google-services.json` con claves de Firebase. Siguen en el historial de git: restringe esas claves o regenéralas.

## Pendiente para una versión final

Icono y pantalla de inicio propios · firma de *release* y APK/AAB de producción · mover la llamada a Gemini a un servidor ·
pantalla para editar el plan · recuperar contraseña · subir `targetSdkVersion` (Google Play lo exige) y actualizar Capacitor.
