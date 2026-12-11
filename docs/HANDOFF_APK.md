> **Versión histórica (v1.1).** El handoff vigente es el **HANDOFF v2** del proyecto de QA en Claude.
> Cómo quedó implementada la v1.2 (qué se hizo, qué se desvió de la especificación y qué falta verificar en el teléfono):
> **[NOTAS_v1.2.md](NOTAS_v1.2.md)**.

# SmokeFree: handoff para el proyecto de QA y mejora

Actualizado: 2026-12-07 · Versión de la app: 1.1 (versionCode 2) · Idioma de trabajo: español

> Súbelo al **conocimiento del proyecto** en Claude junto con `PROMPT_PROYECTO_QA.md` (que va en las *Instrucciones*).
> Mantenlo al día: cada sesión de QA debería terminar actualizando las secciones 8 y 9.

---

## 1. Qué es y en qué punto estamos

App Android para dejar de fumar de forma gradual. La meta diaria de cigarrillos baja en línea recta hasta 0 en el plazo que elige
la persona (1, 3, 6 o 12 meses). Hay temporizador entre cigarrillos con aviso del sistema, ahorro de dinero, cuenta en la nube y un
"Coach IA" opcional con Gemini.

**Estado:** el APK de depuración está instalado y funcionando en el teléfono del usuario. Está en **fase de QA**: se prueba a mano y se corrigen detalles.
Todavía **no está publicada** ni firmada para producción.

**Stack:** React 18 · TypeScript (estricto) · Vite 5 · Tailwind 4 · Capacitor 6 (Android) · Firebase JS SDK 10 (Auth + Firestore) ·
`@capacitor/local-notifications` · Vitest. Gradle 8.2.1 / AGP 8.2.1 · compileSdk y targetSdk 34 · minSdk 22.

## 2. Entorno y forma de trabajo del usuario

- **Windows**, terminal **Git Bash (MINGW64)**, VS Code y Android Studio (con un asistente de IA integrado: revisar siempre su `git diff`).
- Proyecto en `C:\dev\smokefree-control-v2`. Está **fuera de OneDrive a propósito**: dentro de OneDrive `npm ci` fallaba con `EBUSY/EPERM`.
- Node 24.x y npm 11.x en su PC (el proyecto exige Node `^20.19 || >=22.12`).
- **JDK 17** (Eclipse Adoptium, `C:\Program Files\Eclipse Adoptium\jdk-17.0.19.10-hotspot`) para Gradle. Existe `android/oracleJdk-26/` (ignorado en git):
  **no usarlo**, Gradle 8.2.1 no funciona con Java 26.
- Repositorio original analizado: `github.com/Zoroatahualpa/quitSmoking` (la carpeta local se llama `smokefree-control-v2`; confirmar el remoto con `git remote -v`).
- Teléfono: Android; **modelo y versión por confirmar** (pedirlos en la primera sesión de QA).
- Le gusta avanzar **poco a poco**, con pasos cortos, y pega capturas de pantalla de la terminal.

## 3. Firebase y otros servicios

- Proyecto Firebase: ID `smokefree-v2`. App **Web** registrada: `QuitSmokingNow` (de ahí salen los valores `VITE_FIREBASE_*`).
- Authentication: **Correo/contraseña activado**. El proveedor Google está activado en la consola pero **la app no tiene código para usarlo**.
- Firestore: reglas en `firestore.rules` (solo el dueño lee y escribe sus datos). Se publican con
  `firebase deploy --only firestore:rules --project smokefree-v2` → **confirmar en la consola que están publicadas**.
- **Hosting NO se usa.** `firebase.json` debe contener solo el bloque `firestore` (una vez quedó con un segundo bloque inválido).
- No hay `google-services.json` ni Firebase nativo en Android (se usa el SDK web), a propósito.
- `.env` (no versionado): `VITE_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_APP_ID` (+ extras opcionales), `VITE_GEMINI_API_KEY` y `VITE_GEMINI_MODEL`.
  **Nunca pedir ni mostrar valores.** Incidente ya resuelto: las claves tenían 1 carácter de más (una coma) y daban `auth/api-key-not-valid`;
  luego `auth/configuration-not-found` por no haber activado Authentication.
- Por error, `firebase init` llegó a activar APIs de Data Connect / Cloud SQL (se canceló antes de crear nada). **Verificar en Google Cloud** que no exista ninguna instancia de Cloud SQL ni cobros.
- Gemini: modelo por defecto `gemini-3.5-flash-lite`; se cambia con `VITE_GEMINI_MODEL` en `.env` y recompilando. Sin clave la app usa mensajes locales.

## 4. Cómo compilar y actualizar el APK

```bash
cd /c/dev/smokefree-control-v2
npm test                 # pruebas de la lógica (deben pasar todas)
npm run cap:sync         # compila la web (incluye el .env) y la copia a Android
# Android Studio: ▶ con el teléfono conectado (depuración USB), o
# ☰ Build ▸ Generate APKs  →  android/app/build/outputs/apk/debug/app-debug.apk
```

- En cada entrega subir la versión: `sed -i 's/versionCode 1/versionCode 2/; s/versionName "1.0"/versionName "1.1"/' android/app/build.gradle` (ajustar los números).
- Cambiar el `.env` cuenta como cambio: repetir `npm run cap:sync` y reinstalar.
- El APK `release` sale **sin firmar** y no se puede instalar. Para probar se usa siempre el de `debug`.
- Si "App no instalada": desinstalar la anterior e instalar de nuevo (los datos están en Firebase, solo hay que iniciar sesión otra vez).
- Para ver la consola de la app en el teléfono: `chrome://inspect/#devices` en Chrome del PC (`webContentsDebuggingEnabled` está en `true` mientras dure el QA).

## 5. Estructura del proyecto

```
android/                      proyecto Android (Capacitor); icono de aviso en res/drawable/ic_stat_smokefree.xml
docs/                         este handoff y las instrucciones del proyecto de QA
src/
├── main.tsx · App.tsx · index.css · types.ts
├── screens/   AuthScreen.tsx · Onboarding.tsx
├── hooks/     useSmokeFree.ts (estado central) · useNow · useOnline · useTheme
└── lib/       plan.ts (lógica pura) · firebase.ts · gemini.ts · notifications.ts · parsers.ts   (+ *.test.ts)
firestore.rules · firebase.json · capacitor.config.ts · .env.example
```

## 6. Decisiones de diseño (no cambiar sin avisar)

1. **Estado derivado.** No se guardan temporizadores. La cuenta atrás se calcula con el perfil + los registros del día + la hora actual. Por eso sobrevive a cerrar la app o cambiar de teléfono.
2. **Fecha local.** El "día del plan" es `YYYY-MM-DD` en hora local. Cambia a **medianoche**; excepción: si la persona se duerme *después* de medianoche (p. ej. 02:00–10:00), cambia a la mitad de su sueño para no partirle el día. (Antes de la v1.1 era la mitad del sueño para todos: a las 00:50 seguía en el día anterior; se corrigió.)
3. **Meta diaria:** lineal desde el consumo habitual hasta 0 en `monthsToQuit × 30` días, redondeada hacia arriba (`dailyTargetFor`).
4. **Espera entre cigarrillos:** `minutos hasta dormir ÷ (cigarrillos restantes + 1)`, mínimo 5 min (`nextAllowedAt`). Se reajusta sola si la persona se adelanta o empieza tarde.
5. **Estados de un registro:** `first`, `controlled`, `early` (antes de tiempo), `over` (con la meta del día agotada).
6. **Ahorro por cigarrillo:** `max(0, minutos esperados ÷ ritmo de antes − 1) × costo por cigarrillo`. El primer cigarrillo cuenta desde que la persona pulsa *Desperté*.
7. **Firestore:** listeners en vivo, caché local (funciona sin internet), **sin índices compuestos** (se filtra por `dayKey` y se ordena en el cliente), `totalSavings` se actualiza con `increment` en el mismo batch que el registro.
8. **Avisos:** un solo aviso programado (id 1001) a la hora `nextAt`, con alarma inexacta `allowWhileIdle` (Android puede retrasarlo unos minutos). Se pide permiso al pulsar *Desperté*.
9. **Gemini:** la clave va en un encabezado, el nombre real **no se envía** (solo el marcador `{{nombre}}`), tope de 1024 tokens, reintento sin ajuste de razonamiento y mensaje local si falla.
10. **Doble toque protegido:** 2 s de bloqueo entre registros. Hay "Deshacer último".
11. **Tema** guardado con la clave `sf_theme` (la lee también `index.html`).

## 7. Modelo de datos

```
users/{uid}            name, cigarettesPerDay, packPrice, cigarettesPerPack, sleepTime, wakeTime, monthsToQuit,
                       planStartDate, totalSavings, wakeUp {dayKey, at}, createdAt
users/{uid}/logs/{id}  timestamp, dayKey, status (first|controlled|early|over), savings
```
Los datos de prueba hechos con versiones anteriores a la v1.0 usaban el campo `date` y ya no se leen.

## 8. Historial de cambios

| Versión | Qué cambió |
|---|---|
| 1.0 | Reestructura del proyecto, fecha local, nueva lógica de espera y ahorro, estado derivado, Firestore sin índices y con caché, avisos del sistema, validación del onboarding, deshacer, Gemini con modelo configurable, Android limpio (sin Google Services). |
| 1.1 | **QA-001:** el día cambia a medianoche (excepto quien se duerme tras medianoche). **QA-002:** la lista de registros de hoy tiene altura máxima con barra de desplazamiento vertical visible y muestra el total. |

## 9. Estado, bugs y pendientes de QA

| ID | Descripción | Estado |
|---|---|---|
| QA-001 | A las 00:50 la app seguía en el mismo día y no reiniciaba la cuenta de cigarrillos | Corregido en 1.1 (**verificar en teléfono pasada la medianoche**) |
| QA-002 | La lista de cigarrillos de hoy crecía sin límite | Corregido en 1.1 (**verificar con más de 5 registros**) |
| QA-003 | Si la persona sigue despierta pasada la medianoche, al cambiar el día debe pulsar *Desperté* otra vez y las esperas del nuevo día se calculan hasta las 23:00 del nuevo día | Conocido, aceptado por ahora. Posible mejora: botón "Sigo despierto" |

**Por verificar en el teléfono** (nada de esto está confirmado todavía): llegada del aviso con la app cerrada · permiso de notificaciones en Android 13+ ·
modo avión y sincronización posterior · si el Coach responde con Gemini real o con mensajes locales · reabrir la app a mitad de una espera ·
modo oscuro · que las reglas de Firestore estén publicadas.

Checklist completo en el `README.md` (sección 5). Truco para probar rápido: crear una cuenta con *Despertar* una hora antes de ahora y *Dormir* dentro de 2 horas (la espera queda en unos 6 minutos con 20 cigarrillos/día).

## 10. Hoja de ruta (en este orden)

1. **QA y estabilidad** (ahora): cerrar los puntos de la sección 9.
2. **Producto:** pantalla para **editar el plan**, recuperar contraseña, historial y estadísticas, icono y pantalla de inicio propios, textos.
3. **Preparar Google Play:** subir a **API 36** (implica actualizar Capacitor, Gradle y el plugin de Android; hacerlo **antes** de integrar anuncios y pagos, para no integrar dos veces), firma de *release* y `.aab`, política de privacidad, formulario de seguridad de datos, ficha de la tienda.
4. **Backend para Gemini** (Cloud Function + App Check): saca la clave del APK y permite cuotas por usuario.
5. **Monetización** (sección 11).
6. **Inicio de sesión con Google** (nativo, con plugin; exige SHA-1, `google-services.json` y pantalla de consentimiento).

## 11. Monetización: anuncios + premium

Datos verificados el 2026-12-07; **confirmar vigencia** antes de decidir.

**Recomendación:** una sola app con un nivel gratuito (con anuncios discretos) y **Premium** que quita los anuncios y añade funciones. No publicar dos apps distintas (se parten reseñas y usuarios).

- **Lo gratis debe seguir siendo útil:** plan, temporizador, avisos y registro del día. Bloquear lo esencial perjudica la retención y las reseñas en una app de salud.
- **Premium (ideas):** sin anuncios · historial y estadísticas completas (gráficas, rachas, ahorro proyectado) · plan personalizado/editable · Coach IA con más mensajes al día · recordatorios y avisos personalizables · exportar datos · temas.
- **Precio:** como el recorrido típico es de meses, encajan bien un **pase anual + compra única "de por vida"** (y opcionalmente mensual); una suscripción mensual sola puede sentirse castigadora.
- **Anuncios:** plugin `@capacitor-community/admob` (la versión debe coincidir con la de Capacitor: v6 para Capacitor 6, v7 para 7, v8 para 8) con consentimiento UMP para EEE/Reino Unido.
  Banner discreto, **sin intersticiales** al principio, **nunca** en el momento de un cigarrillo adelantado ni cerca del botón principal. Bloquear en AdMob las categorías sensibles (alcohol, apuestas, vapeo/tabaco, adelgazamiento, citas). Usar IDs de anuncio de prueba hasta el final y no hacer clic en los propios anuncios.
- **Pagos:** `@revenuecat/purchases-capacitor` envuelve Google Play Billing y maneja "entitlements" (permisos premium); alternativa: Play Billing directo.
- **Seguridad del premium (importante):** con las reglas actuales el dueño puede escribir cualquier campo de su documento `users/{uid}`, así que **no guardar `isPremium` ahí** como fuente de verdad.
  Leer el entitlement desde RevenueCat o ponerlo desde el backend (webhook) y bloquear en las reglas la escritura de ese campo desde el cliente.
- **Comisiones de Google Play** (en cambio): en EE. UU., Reino Unido y EEE desde el 30-jun-2026 el servicio parte en 10 % de los primeros US$1 M anuales más 5 % de facturación; en el resto de mercados sigue 15 % en los primeros US$1 M. Revisar la página oficial de tarifas.
- **Expectativas:** con pocos usuarios los banners dan muy poco; lo que más suele pesar es la conversión a premium. Medir antes de invertir.
- **Orden sugerido:** QA → API 36/Capacitor → cuenta de desarrollador (pago único de US$25) y **prueba cerrada** (cuentas personales nuevas: 12 testers durante 14 días seguidos antes de pedir producción) → Premium con RevenueCat → anuncios.

## 12. Seguridad y riesgos conocidos

- La **clave de Gemini va dentro del APK** y puede extraerse. Aceptable solo para pruebas propias, con clave exclusiva y cuota baja. Antes de repartir la app: backend.
- Versiones antiguas del repo subieron `google-services.json` con claves de Firebase: siguen en el historial de git. **Restringir o regenerar** esas claves en Google Cloud ▸ Credenciales.
- El APK es de **depuración** con inspección remota activada: no repartir fuera del QA.
- Reglas de Firestore: solo dueño; no validan la forma de los datos (mejora posible, requiere el emulador para probarlas).
- Privacidad: no se envía el nombre a Gemini; en el nivel gratuito de la API Google puede usar el contenido para mejorar sus productos (revisar términos).

## 13. Convenciones de entrega

- Cambios como **archivos completos con ruta exacta**, o un zip con solo los archivos modificados (el usuario los copia encima del repo). Un `.patch` puede fallar en Windows por los saltos de línea (CRLF).
- Cada cambio de lógica lleva prueba automática (`src/lib/*.test.ts`). `npm test` y `npm run build` deben pasar.
- Comandos para **Git Bash**. Para borrar: `rm -f`. Para matar procesos: `taskkill //F //IM node.exe`.
- Verificar el `.env` sin mostrar valores: imprimir solo largos (`VITE_FIREBASE_API_KEY` debe medir 39).
- Tras cada entrega: subir `versionCode`/`versionName`, `git add -A`, `git commit`, y `git push` solo cuando el QA del cambio esté hecho.

## 14. Datos que faltan (pedirlos al empezar)

Modelo y versión de Android del teléfono · si los avisos llegan con la app cerrada · si el Coach usa Gemini real · si las reglas de Firestore están publicadas ·
remoto de git (`git remote -v`) · si hay instancias de Cloud SQL creadas por error · intención de publicar en Google Play (¿cuándo?) y tipo de cuenta de desarrollador (personal u organización).
