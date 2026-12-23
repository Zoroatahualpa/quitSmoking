# Guía del código de SmokeFree

Para entender tu propio programa. Cifras de la v1.4: unas **4.000 líneas de TypeScript** en 23 archivos, 850 líneas de pruebas, 140 de CSS.
Se explica de lo general a lo particular. Los nombres de funciones y archivos son reales: puedes buscarlos en VS Code con **Ctrl + P** (archivos) y **Ctrl + Shift + F** (texto).

## 1. Lenguajes y herramientas

| Lenguaje | Dónde está | Para qué sirve |
|---|---|---|
| **TypeScript** (`.ts`) | `src/lib`, `src/hooks` | La lógica: reglas del plan, datos, Firebase. Es JavaScript con **tipos**: declaras la forma de cada dato y el editor te avisa si te equivocas. |
| **TSX** (`.tsx`) | `src/App.tsx`, `src/components`, `src/screens` | TypeScript mezclado con marcas parecidas a HTML (se llama JSX) para dibujar pantallas con React. |
| **HTML** | `index.html` | Una página casi vacía con un `<div id="root">`, donde React dibuja todo. |
| **CSS + Tailwind** | `src/index.css` y los `className="..."` | El aspecto. Tailwind son clases cortas (`p-4`, `rounded-2xl`) en vez de CSS escrito a mano. |
| **Java y Gradle** | `android/` | La cáscara de Android que genera Capacitor. Casi no la tocas: 3 archivos Java y 6 de Gradle, que es lo que compila el APK. |
| **XML** | `android/.../res`, `AndroidManifest.xml` | Recursos de Android: nombre, iconos, permisos. |
| **Reglas de Firestore** | `firestore.rules` | Un mini-lenguaje de Firebase que dice quién puede leer o escribir cada dato. |
| **JSON** | `package.json`, `firebase.json` | Configuración: librerías, scripts (`npm run ...`). |

Los comandos de Git Bash (`npm`, `git`) no son parte de la app: son herramientas para construirla.

Herramientas principales: **React 18** (pantallas), **Vite 5** (empaqueta tu código), **Tailwind 4**, **Capacitor 6** (mete tu web dentro de una app Android),
**Firebase 10** (cuentas y base de datos), **Gemini** (mensajes del Coach), **Vitest** (pruebas).

## 2. La idea general

Tu app es **una página web dentro de una app Android**:

```
Teléfono Android
 └─ APK (cáscara Java que crea Capacitor)
     └─ WebView (un mini navegador)
         └─ Tu web: React + TypeScript   ← aquí vive casi todo lo que programas
              ├─ Firebase Auth      → quién eres
              ├─ Firestore          → tus datos en la nube
              ├─ Gemini             → mensajes del Coach
              └─ Plugins nativos    → avisos del sistema, ajustes de batería
```

Al generar el APK ocurre esto:
1. `npm run build`: `tsc` revisa los tipos y Vite convierte tu TypeScript en JavaScript, HTML y CSS normales dentro de `dist/`.
2. `cap sync`: copia `dist/` dentro del proyecto Android.
3. Gradle compila ese proyecto y produce `app-debug.apk`.

## 3. Mapa de carpetas (`src/`)

| Parte | Qué contiene |
|---|---|
| `types.ts` | Los **moldes** de los datos: `UserData`, `Profile`, `DaySummary`, `CigaretteLog`. |
| `lib/` | Lógica sin pantallas: `plan.ts` (reglas), `cycle.ts` (ciclo del día), `firebase.ts`, `gemini.ts`, `notifications.ts`, `parsers.ts`, `format.ts`. |
| `hooks/` | `useSmokeFree.ts` (el cerebro) y tres ayudantes: `useNow`, `useOnline`, `useTheme`. |
| `components/` | Piezas de pantalla: cuenta atrás, ventanas emergentes, editar plan, etc. |
| `screens/` | Pantallas completas: login y onboarding. |
| `App.tsx`, `main.tsx` | La raíz que lo une todo. |

`lib/` no sabe nada de pantallas. Por eso se puede probar con facilidad, y eso es lo que hacen las 112 pruebas.

## 4. Qué pasa al abrir la app

1. `index.html` carga `main.tsx`, que ejecuta `createRoot(...).render(<App />)`.
2. `App` comprueba si Firebase está configurado. Si no, muestra "Falta configurar Firebase".
3. `subscribeToAuth` pregunta si hay una sesión iniciada. Sin sesión muestra `AuthScreen`; con sesión pasa a `MainApp`.
4. `MainApp` llama a `useSmokeFree(usuario)`, que abre **tres suscripciones en vivo**: perfil, días y registros del día.
5. Según lo que llegue calcula una `phase`: `loading`, `error`, `onboarding` o `ready`.
6. Con `ready` aparece `Home`, que muestra el día abierto (`AwakeView`) o la pantalla Durmiendo (`SleepingView`).

## 5. Ideas de programación que ya usas

- **Tipo e interface:** un molde. `DaySummary` dice que un día tiene `wakeUpAt: number`, `target: number`, etc.

  ```ts
  export interface DaySummary {
    dayKey: string;
    wakeUpAt: number;
    sleepAt: number | null;   // number O null: solo existe si pulsaste "Me voy a dormir"
    smoked: number;
    target: number;
    // ...
  }
  ```
- **Función pura:** recibe datos y devuelve un resultado, sin cambiar nada fuera. Casi toda `lib/` es así. Misma entrada, misma salida: por eso se prueba fácil.
- **Componente:** una función que recibe datos (*props*) y devuelve pantalla (JSX).
- **Estado (`useState`):** un dato que, al cambiar, vuelve a dibujar la pantalla.
- **Efecto (`useEffect`):** código que corre cuando algo cambia. Los de tu app abren una suscripción y **devuelven la función que la cierra**, para no dejar basura.
- **Hook propio:** una función que empieza por `use` y reúne estado y efectos. El más simple es `useNow`:

  ```ts
  export function useNow(intervalMs = 1000): number {
    const [now, setNow] = useState(() => Date.now());          // la hora actual, como estado
    useEffect(() => {
      const refresh = () => setNow(Date.now());
      const id = window.setInterval(refresh, intervalMs);      // cada segundo la actualiza
      document.addEventListener('visibilitychange', refresh);  // y al volver a la app
      return () => {                                           // al terminar: limpia
        window.clearInterval(id);
        document.removeEventListener('visibilitychange', refresh);
      };
    }, [intervalMs]);
    return now;
  }
  ```
- **Promesa y `async/await`:** guardar en Firebase tarda, así que devuelve una promesa que resuelve más tarde.
- **Listener (`onSnapshot`):** Firestore te avisa cada vez que un dato cambia, en vez de que tú preguntes.
- **Estado derivado:** la idea más importante de tu app. **No guardas la cuenta atrás; guardas los datos y la calculas.**
  Es como guardar los sumandos en vez del resultado: al reabrir la app o usarla en otro teléfono, todo se reconstruye igual.
- **Inmutabilidad:** no modificas un objeto, creas uno nuevo con el cambio, como en `countLog`: `{ ...day, smoked: day.smoked + 1 }`.

## 6. La lógica del plan, punto por punto

**a) Tope diario (`dailyTargetFor`).** Baja en línea recta desde tu consumo hasta 0:

```ts
const total = totalPlanDays(u.monthsToQuit);             // meses × 30
const elapsed = planDayIndex(planStartDate, dayKey);     // días desde el inicio
if (elapsed >= total) return 0;
return Math.ceil((u.cigarettesPerDay * (total - elapsed)) / total);
```

`Math.ceil` redondea hacia arriba, así el tope nunca baja más rápido que la recta. Con base 20 y 1 mes: el día 1 es 20 y el día 16 es 10. Es un **tope**, no una cuota.

**b) Horas despierto (`estimateSleepMin`, `awakeMinFor`).** Horas despierto = 24 h menos el sueño. El sueño es el promedio de tus últimas 7 noches reales
(desde *Me voy a dormir* hasta el siguiente *Desperté*). Se necesitan al menos 3 noches, cada una entre 3 y 12 h. Si no hay datos se usa lo que dijiste en el onboarding.

**c) Espera fija (`intervalMinFor`).**

```ts
if (target <= 0) return 0;
return Math.max(MIN_INTERVAL_MIN, Math.ceil(awakeMin / target));
```

Con 16 h despierto (960 min) y tope 20: 960 ÷ 20 = **48 min**. Es la misma durante todo el día y queda congelada al pulsar *Desperté*.

**d) Próximo cigarrillo (`nextCigaretteAt`).** Es la hora del último cigarrillo **real** más la espera. Si fumas a las 07:10, el siguiente es a las 07:58.
Si esperas hasta las 08:30, el siguiente es a las 09:18: no se "recupera" el tiempo esperado de más. Si todavía no fumaste, o ya llegaste al tope, no hay cuenta.
El aviso del sistema (`notificationAt`) solo se programa si queda cupo y cae antes de la hora esperada de dormir.

**e) Clasificar un cigarrillo (`classifyCigarette`).**

```ts
if (p.smokedBefore >= p.target) {
  const calibrating = p.inAdjustment && p.smokedBefore >= p.baseline;
  return { status: 'over', calibrating, needsPause: !calibrating };
}
if (p.smokedBefore === 0) return { status: 'first', calibrating: false, needsPause: false };
const early = p.nextAt !== null && p.now < p.nextAt;
return { status: early ? 'early' : 'controlled', calibrating: false, needsPause: false };
```

- Si ya llegaste al tope, es `over`. Dentro de tus primeros 7 días, si además superas tu consumo declarado, es "ajuste de hábito": sin pausa ni regaño.
- Si es el primero del día, es `first`.
- Si todavía no terminó la espera, es `early` (cuenta como fallo y reinicia la cuenta). Si ya terminó, es `controlled`.

**f) El día (`cycle.ts`).** Un día va de *Desperté* a *Me voy a dormir*.
- `buildNewDay` crea el día y **congela** base, tope, costo, horas despierto y espera. Su clave es la fecha local, con sufijo `-2` si despiertas dos veces el mismo día.
- `latestDayClosure` decide si el día terminó: por el botón, o por inferencia (ya cruzaste una medianoche y pasaron al menos `max(4 h, espera + 1 h)` sin actividad). La inferencia **no se guarda**, se calcula cada vez.
- `deriveCycle` junta todo en una "vista": si estás despierto o durmiendo, el próximo cigarrillo, los ahorros y la pregunta pendiente. La pantalla solo dibuja lo que esa vista dice.

**g) Dinero (`daySavings`).** El costo de un cigarrillo es el precio de la caja entre los cigarrillos que trae, y se guarda en centavos. Cada día calcula dos ahorros:
contra la meta, `(tope − fumados) × costo`, y contra tu hábito, `(base − fumados) × costo`, nunca negativos. El total suma el segundo de los días cerrados.
Ejemplo: caja de $10 con 20 cigarrillos (50 centavos cada uno), base 20, tope 18 y 15 fumados. Ahorro contra la meta: 3 × 50 = $1.50. Ahorro contra el hábito: 5 × 50 = $2.50.

**h) Primera semana (`effectiveBase`, `pendingBaseQuestion`).** Durante los primeros 7 días, si fumas más de lo declarado, esa cifra puede convertirse en tu nuevo punto de partida (solo sube).
La app te lo pregunta al cerrar el día.

**i) Editar el plan (`planStartForDay`, `planDayForTarget`, `previewPlan`).** "Retroceder el día" es mover la fecha de inicio del plan a una fecha más reciente.
`planDayForTarget` busca el primer día del plan nuevo que deja el mismo tope. `previewPlan` calcula la vista previa antes de guardar.

## 7. Los datos (Firestore)

```
users/{uid}                  tu perfil y tu plan
users/{uid}/days/{dayKey}    un documento por día (con la instantánea congelada)
users/{uid}/logs/{id}        un documento por cigarrillo
```

- `firebase.ts` tiene las funciones `watch...` (lectura en vivo) y las de escritura. Para guardar un cigarrillo usa un **batch**: escribe el registro y actualiza los contadores del día
  en un solo paso, así nunca quedan desincronizados.
- `parsers.ts` valida lo que llega de la nube: si falta algo, descarta el documento en vez de romper la pantalla.
- Firestore guarda una copia en el teléfono, por eso la app funciona sin internet y sincroniza después.
- `firestore.rules` garantiza que solo tú lees y escribes tus datos.

## 8. El cerebro: `useSmokeFree.ts`

Contiene, en este orden:
1. El **estado**: perfil, días, registros, errores, aviso, mensaje del Coach, pausa.
2. Los **tres efectos** de suscripción y el cálculo de `phase`.
3. `cycle = deriveCycle(...)`: se recalcula en cada dibujo, con un reloj de 30 segundos.
4. Un efecto que programa o cancela el aviso del sistema.
5. Las **acciones** que usan los botones: `wakeUp`, `goToSleep`, `smoke`, `undoLast`, `answerBase`, `savePlan`, entre otras.

El botón de fumar sigue este camino: `smoke` decide si estás despierto, durmiendo o sin día. `attempt_` pregunta si corresponde la **pausa**.
Si no, `register` guarda el cigarrillo y pide el mensaje del Coach. Un bloqueo de 2 segundos evita registrar dos cigarrillos por un doble toque.

## 9. Las pantallas

- **`AuthScreen`:** iniciar sesión o registrarse.
- **`Onboarding`:** 4 pasos con validación en cada uno.
- **`Home`:** encabezado, aviso de batería y la vista de día abierto o de Durmiendo.
- **`ActionArea`:** la cuenta atrás y los botones. Es el **único** componente que se redibuja cada segundo (`useNow(1000)`), para no gastar batería.
- **`SleepingView`:** resumen del día cerrado y vista previa del siguiente.
- **`Modals` y `EditPlanModal`:** pausa, "¿Te acabas de despertar?", ayuda de batería y editar plan.
- **Tema claro y oscuro:** se pasa como un dato (`theme`) y cada componente elige clases según `isDark`.

## 10. Gemini, avisos y Android

- **`gemini.ts`:** arma un texto de instrucciones distinto según el momento (`buildPrompt`) y lo envía con `fetch` a la API de Google. El nombre real **nunca viaja**:
  va el marcador `{{nombre}}` y la app lo reemplaza al volver. Si falla o no hay clave, usa mensajes locales.
- **`notifications.ts`:** programa un único aviso con el plugin de notificaciones de Capacitor.
- **`capacitor.config.ts` y `MainActivity.java`:** declaran el identificador `com.smokefree.app` y la actividad que contiene el WebView.
- **Iconos:** viven en `android/app/src/main/res/mipmap-*` (PNG) y salen de `design/icono-original.jpeg`.

## 11. Las pruebas

Una prueba de `plan.test.ts` se ve así:

```ts
it('tabla de la sección 15.4', () => {
  expect(intervalMinFor(960, 20)).toBe(48);
});
```

Dice: "con 960 minutos despierto y tope 20, la espera debe ser 48". `npm test` ejecuta las 112 y te avisa si un cambio rompió algo.
Prueban la lógica en distintas zonas horarias; las pantallas se probaron aparte con un Firebase simulado.

## 12. ¿Dónde cambio...?

| Quiero cambiar... | Archivo | Qué buscar |
|---|---|---|
| Un texto de una pantalla | `src/components/*.tsx`, `src/App.tsx`, `src/screens/*.tsx` | El texto, con **Ctrl + Shift + F** |
| La espera mínima | `src/lib/plan.ts` | `MIN_INTERVAL_MIN` |
| Los plazos que se pueden elegir al editar el plan | `src/lib/plan.ts` | `PLAN_TERMS_MONTHS` |
| Cuántos días dura el ajuste de la primera semana | `src/lib/plan.ts` | `AJUSTE_DIAS` |
| Los segundos de la pausa | `src/lib/plan.ts` | `PAUSE_SECONDS` |
| Las horas sin actividad para dar por dormida a la persona | `src/lib/plan.ts` | `INFERENCE_MIN_INACTIVITY_MIN` |
| El modelo de Gemini | `.env` | `VITE_GEMINI_MODEL` (y luego `npm run cap:sync`) |
| Lo que dice el Coach | `src/lib/gemini.ts` | `buildPrompt` y `getFallbackMessage` |
| Colores y fuentes | `src/index.css` y los `className` | Clases como `bg-emerald-50` |
| El nombre de la app | `capacitor.config.ts` y `android/.../res/values/strings.xml` | `appName` |
| El icono | `android/app/src/main/res/mipmap-*` | Ver `docs/NOTAS_v1.4.md` |
| Los permisos de Android | `android/app/src/main/AndroidManifest.xml` | `uses-permission` |
| Quién puede leer los datos | `firestore.rules` | `allow read, write` |
| La versión de la app | `android/app/build.gradle` | `versionCode` y `versionName` |

## 13. Aprender con tu propio código

**Orden de lectura sugerido:** `types.ts` (77 líneas), `format.ts` (38), `plan.ts` (360) con `plan.test.ts` al lado, `cycle.ts` (286), `useNow.ts` (17),
`ActionArea.tsx` (123), `useSmokeFree.ts` (432) y por último `App.tsx`.
En VS Code, **Ctrl + clic** sobre un nombre te lleva a su definición, y pasar el cursor por encima muestra su tipo.

**Ejercicios cortos**, de menor a mayor:
1. Cambia `MIN_INTERVAL_MIN` de 5 a 10 y ejecuta `npm test`. Verás qué pruebas fallan y por qué.
2. Escribe una prueba nueva: que `formatInterval(90)` devuelva `"90 min"`.
3. Cambia un texto de la pantalla (por ejemplo "¡Puedes fumar!" en `ActionArea.tsx`) y míralo con `npm run dev`.
4. Cambia `AJUSTE_DIAS` de 7 a 10, corre las pruebas y observa qué cambia.
5. Añade el plazo de 18 meses en `PLAN_TERMS_MONTHS` (tendrás que actualizar la prueba que lista los plazos) y compruébalo en *Editar plan*.

**Para estudiar la base:** javascript.info (tiene versión en español), react.dev (la guía oficial, también en español) y la documentación de TypeScript en typescriptlang.org.

## Glosario

- **Prop:** un dato que un componente recibe de quien lo usa.
- **Hook:** función de React que empieza por `use` y le da "memoria" o "efectos" a un componente.
- **Build / compilar:** convertir tu código en lo que entiende el navegador o el teléfono.
- **Dependencia:** una librería de otra gente que tu proyecto usa (está en `package.json`).
- **Plugin de Capacitor:** un puente entre tu web y una función del teléfono (avisos, ajustes).
- **Snapshot (instantánea):** una foto de datos en un momento; cada día guarda la suya para que editar el plan no reescriba el pasado.
