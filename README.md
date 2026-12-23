# SmokeFree

App para dejar de fumar de forma gradual, hecha con React + Vite + Tailwind y empaquetada
como app Android con Capacitor.

- **Plan gradual:** el tope diario baja en línea recta hasta 0 en el plazo que elijas (1, 3, 6 o 12 meses). Es un tope, no una cuota.
- **Plan editable:** puedes cambiar el plazo o retroceder (o avanzar) el día del plan desde la app, con vista previa de tu nuevo tope.
- **Temporizador:** espera fija entre cigarrillos, contada desde el último cigarrillo real, y aviso del sistema cuando termina (también con la app cerrada).
- **Ahorro real en dólares:** lo que no gastaste frente a tu meta y frente a tu hábito de antes.
- **Cuenta en la nube:** Firebase Auth + Firestore, con caché en el teléfono (funciona sin internet y sincroniza después).
- **Coach IA (opcional):** un mensaje corto con Gemini después de cada registro. Sin clave usa mensajes locales.

## Estructura

```
index.html · package.json · capacitor.config.ts · vite.config.ts · tsconfig.json
firestore.rules · firebase.json · .env.example
android/                      proyecto Android (Capacitor)
docs/                         GUIA_DEL_CODIGO.md (cómo funciona el programa), NOTAS_v1.4/1.3/1.2.md, HANDOFF_APK.md (histórico v1.1) y PROMPT_PROYECTO_QA.md
design/                       icono-original.jpeg: el diseño del que salen los iconos de Android
src/
├── main.tsx · App.tsx · index.css · types.ts
├── screens/   AuthScreen.tsx · Onboarding.tsx
├── components/ ActionArea · SleepingView · EditPlanModal · Modals (pausa, "¿Te acabas de despertar?", batería) · CoachCard · ui
├── hooks/     useSmokeFree.ts (estado central) · useNow · useOnline · useTheme
└── lib/
    ├── plan.ts            reglas del plan: meta, horas despierto, espera fija, ahorro, base
    ├── cycle.ts           ciclo de día: Desperté → Me voy a dormir, sueño inferido, vista derivada
    ├── format.ts          dólares, duraciones, intervalos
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

> **¿Quieres entender el código?** Empieza por [`docs/GUIA_DEL_CODIGO.md`](docs/GUIA_DEL_CODIGO.md): lenguajes, mapa de carpetas, la lógica del plan y ejercicios.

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

El protocolo completo del ciclo de día (23 casos) está en el handoff del proyecto de QA, sección 16.3.
Resumen de lo esencial de la v1.2:

- [ ] Registrarse, cerrar la app por completo y volver a abrirla: sigues dentro de tu cuenta.
- [ ] *Desperté* pide permiso de notificaciones (Android 13 o superior). Antes del primer cigarrillo **no** hay cuenta atrás ni aviso.
- [ ] Meta 20 y 16 h despierto: primer cigarrillo a las 07:10 → el siguiente figura a las 07:58. Si esperas hasta las 08:30, el siguiente es a las 09:18.
- [ ] Un cigarrillo antes de tiempo queda como **Adelantado / Fallo** y reinicia la espera.
- [ ] Con la app **cerrada**, llega el aviso de fin de espera (puede tardar unos minutos con ahorro de batería: ver la tarjeta de ayuda).
- [ ] Un cigarrillo a las 00:40 se suma al mismo día, sin pedir *Desperté*.
- [ ] *Me voy a dormir* pide confirmación, muestra el resumen (fumados de permitidos, ahorro contra la meta y contra el hábito) y deja *Durmiendo* con la meta y la espera de mañana.
- [ ] Con el último cigarrillo a las 22:30 y sin actividad, pasadas las 02:30 la app muestra el día cerrado y no envía avisos.
- [ ] Registrar un cigarrillo con el día cerrado pregunta **¿Te acabas de despertar?** y respeta la respuesta.
- [ ] Al llegar al tope, registrar otro abre la **pausa de 60 s** con el Coach; *Esperar* no registra; *Registrar de todos modos* guarda un "Fuera del tope".
- [ ] Primera semana: si fumas más de lo declarado, esos cigarrillos salen como **Ajuste de hábito** (sin pausa ni regaño) y al cerrar el día se pregunta si tomas esa cifra como punto de partida.
- [ ] *Editar plan*: retrocede el día del plan y comprueba que el tope de hoy sube y que la espera cambia al instante; luego alarga el plazo con *Mantener mi tope de hoy* y comprueba que el tope no cambia.
- [ ] *Deshacer último* borra el registro y devuelve los contadores del día (solo con el día abierto).
- [ ] Con más de 5 registros, la lista de hoy se desplaza dentro de su recuadro, con barra vertical visible.
- [ ] Modo avión: registra un cigarrillo, aparece "Sin conexión"; al volver internet se sincroniza.
- [ ] Modo oscuro se conserva al reabrir.

Truco para probar los avisos rápido: crea una cuenta con **100 cigarrillos al día** (espera de unos 10 a 14 minutos).
Para simular horas (medianoche, 4 h de inactividad) mueve el reloj del teléfono con la hora automática desactivada y vuélvela a activar al terminar.
Para repetir pruebas desde cero crea otra cuenta (por ejemplo `tucorreo+2@gmail.com`).

## Cómo funciona el plan

- **El día lo define el *Desperté*:** empieza cuando pulsas *Desperté* y termina cuando pulsas *Me voy a dormir*.
  No se parte a medianoche. Si no pulsas el botón, la app da el día por cerrado cuando ya cruzaste una medianoche
  y pasaron al menos 4 horas sin actividad (o la espera del día + 1 h, si es mayor).
  Un registro con el día cerrado pregunta **¿Te acabas de despertar?**, así un olvido o un falso positivo no daña los datos.
- **Tope de hoy:** baja en línea recta desde tu punto de partida hasta 0 al cumplirse el plazo (se redondea hacia arriba).
  Es un tope: si aguantas más, fumas menos y no pasa nada.
- **Espera fija:** `horas despierto ÷ tope`, en minutos (con 16 h despierto y tope 20: 48 min). Es la misma durante todo el día
  y se cuenta desde el cigarrillo **real**. No se acorta al acercarse la hora de dormir. Las horas despierto son
  24 h menos tu sueño estimado: el promedio de tus últimas noches reales (cerradas con el botón; mínimo 3) o, si no hay,
  lo que indicaste en el onboarding. Mínimo interno de 5 min.
- **Cigarrillo adelantado:** queda marcado como fallo, pero reinicia la espera. Al llegar al tope, los siguientes quedan como
  "Fuera del tope", con una **pausa de 60 s** y un mensaje firme del Coach. Nunca se bloquea el registro.
- **Ahorro en dólares:** costo de un cigarrillo = precio de la caja ÷ cigarrillos de la caja. Cada día se calcula
  *contra la meta* (`(tope − fumados) × costo`) y *contra tu hábito* (`(base − fumados) × costo`); el total suma el segundo
  de los días cerrados. Durante el día se muestra como provisional.
- **Editar el plan:** el botón de ajustes del encabezado (o *Cambiar plazo o día del plan*) abre la pantalla *Editar plan*.
  Ahí eliges el **plazo** (1, 2, 3, 4, 6, 9 o 12 meses) y el **día del plan** en el que estás. Retroceder el día sube tu tope; avanzar lo baja.
  *Mantener mi tope de hoy* calcula el día que deja el mismo tope al cambiar el plazo. Antes de guardar ves el tope de hoy, la espera y la fecha en que llegarías a 0.
  Con un día abierto el cambio rige desde ahora (también hoy); con el día cerrado, desde el próximo *Desperté*. Los días ya vividos no se modifican.
- **Primera semana:** durante tus primeros 7 días se contrasta lo que declaraste con lo que registras. Si fumas más, esos
  cigarrillos salen como "Ajuste de hábito" (sin pausa ni regaño) y, al cerrar el día, la app pregunta si tomas esa cifra como
  tu nuevo punto de partida. La base solo sube; las metas de días ya vividos no cambian.
- **Nada se guarda "a mano":** el día abierto, el sueño inferido y la cuenta atrás se reconstruyen desde Firestore,
  por eso sobreviven a cerrar la app o cambiar de teléfono.

### Datos en Firestore

```
users/{uid}                 name, cigarettesPerDay, packPrice, cigarettesPerPack, sleepTime, wakeTime, monthsToQuit, planStartDate
users/{uid}/days/{dayKey}   wakeUpAt, sleepAt?, smoked, earlyCount, overCount, calibratingCount, baseline, target,
                            costPerCigCents, awakeMin, intervalMin, confirmedBase?, baseDeclined?
users/{uid}/logs/{id}       timestamp, dayKey, status (first|controlled|early|over), calibrating
```
`dayKey` es la fecha local del *Desperté* (`2026-12-07`, o `2026-12-07-2` si despiertas dos veces el mismo día).
Cada día guarda una **instantánea** (base, tope, costo, horas despierto, espera): editar el plan después no reescribe la historia.
Solo el dueño de la cuenta puede leer y escribir su información (`firestore.rules`). No hace falta crear índices.
Los datos de las versiones 1.0 y 1.1 (campos `savings`, `totalSavings`, `wakeUp`) se ignoran: usa una cuenta nueva.

## Problemas comunes

| Síntoma | Qué hacer |
|---|---|
| Pantalla "Falta configurar Firebase" | Crea el `.env` (paso 2) y vuelve a ejecutar `npm run cap:sync`. |
| "Firestore no permite leer tus datos" o "rechazó el cambio" | Publica las reglas de `firestore.rules` (paso 2.5). La v1.2 añadió la subcolección `days`: hay que **volver a publicarlas**. |
| Login: "no está activado en Firebase" | Activa Correo/contraseña en Authentication ▸ Método de acceso. |
| Gradle: *Unsupported class file / Java version* | Selecciona JDK 17 como Gradle JDK (ver Requisitos). |
| Gradle: *SDK location not found* | Abre `android/` una vez en Android Studio, o crea `android/local.properties` con `sdk.dir=C:\\Users\\TU_USUARIO\\AppData\\Local\\Android\\Sdk`. |
| Estilos rotos en el teléfono, o un aviso amarillo de WebView | Actualiza *Android System WebView* y *Chrome* desde Play Store (Tailwind 4 necesita Chrome 111 o superior). |
| No llegan avisos | Pulsa *Ver cómo* en la tarjeta de batería de la app (abre los ajustes de SmokeFree): batería *Sin restricciones*, inicio automático y notificaciones permitidas. Android puede retrasar el aviso unos minutos. En Xiaomi/HyperOS, revísalo de nuevo tras cada actualización del sistema. |
| Cambié el `.env` y la app sigue igual | Ejecuta `npm run cap:sync` y reinstala el APK. |
| Los mensajes del Coach siempre se parecen | Es el mensaje local: revisa la clave y el modelo en `chrome://inspect` (sección 3). |

## Seguridad

- No subas `.env` (ya está en `.gitignore`). Los valores `VITE_*` terminan dentro del APK, así que cualquiera con el APK puede leerlos.
  En Firebase eso es lo esperado (la protección real son las reglas), pero conviene restringir la API key en Google Cloud Console ▸ APIs y servicios ▸ Credenciales.
- Las versiones anteriores del repositorio incluían archivos `google-services.json` con claves de Firebase. Siguen en el historial de git: restringe esas claves o regenéralas.

## Pendiente para una versión final

Icono y pantalla de inicio propios · firma de *release* y APK/AAB de producción · mover la llamada a Gemini a un servidor ·
editar el hábito base y el precio del paquete · recuperar contraseña · subir `targetSdkVersion` (Google Play lo exige) y actualizar Capacitor.
