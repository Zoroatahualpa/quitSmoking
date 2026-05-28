# SmokeFree — APK Android para dejar de fumar

> Aplicación móvil Android que ayuda a los usuarios a dejar el tabaquismo mediante reducción gradual controlada, registro en la nube y mensajes motivacionales generados por inteligencia artificial.

---

## ¿Qué hace esta app?

SmokeFree reemplaza la fuerza de voluntad aislada con un sistema estructurado:

1. **Registro diario de cigarrillos** — El usuario indica cuándo fuma. La app calcula intervalos de espera progresivamente más largos.
2. **Plan de reducción gradual** — La meta diaria baja linealmente desde el consumo actual hasta cero en el plazo elegido (1, 3, 6 o 12 meses).
3. **Ahorro económico en tiempo real** — Calcula exactamente cuánto dinero se ahorra por cada cigarrillo que se espera.
4. **Motivación con IA** — Después de cada registro, Gemini genera un mensaje personalizado según el contexto del usuario (éxito, desliz, momento del día).
5. **Autenticación y persistencia en nube** — El progreso se guarda en Firebase y está disponible en cualquier dispositivo.

---

## Funciones principales

| Función | Descripción |
|---------|-------------|
| ⏱ Temporizador inteligente | Cuenta regresiva hasta el próximo cigarrillo permitido |
| 📉 Plan adaptativo | Meta diaria que baja automáticamente cada día |
| 💰 Contador de ahorro | Dinero ahorrado hoy y proyección mensual/anual |
| 🤖 Coach IA (Gemini) | Mensajes motivacionales únicos generados en contexto |
| 🔐 Auth segura | Email + contraseña con Firebase Authentication |
| ☁️ Sincronización | Datos guardados en Firestore, disponibles en todos los dispositivos |
| 🌙 Modo oscuro | Tema oscuro/claro con persistencia local |
| 📱 APK nativa | Compilada con Capacitor — app nativa Android real |

---

## Arquitectura

```
SmokeFree/
├── src/
│   ├── App.tsx                    # Componente raíz — decide Auth vs App
│   ├── types.ts                   # Interfaces TypeScript compartidas
│   ├── index.css                  # Estilos globales + Tailwind
│   ├── main.tsx                   # Entry point de React
│   │
│   ├── hooks/
│   │   └── useSmokeFree.ts        # Lógica central: estado + Firebase + Gemini
│   │
│   ├── screens/
│   │   └── AuthScreen.tsx         # Login + Registro con Firebase Auth
│   │
│   └── lib/
│       ├── firebase.ts            # Inicialización + helpers de Auth y Firestore
│       └── gemini.ts              # Integración con Gemini API (mensajes IA)
│
├── android/                       # Proyecto Android (generado por Capacitor)
│   └── app/src/main/...           # Aquí abre Android Studio
│
├── capacitor.config.ts            # Configuración de Capacitor
├── firestore.rules                # Reglas de seguridad de Firestore
├── vite.config.ts                 # Configuración de Vite
└── .env.example                   # Variables de entorno requeridas
```

### Stack tecnológico

| Capa | Tecnología | Por qué |
|------|-----------|---------|
| UI | React 18 + TypeScript | Tipado fuerte, componentes reutilizables |
| Estilos | Tailwind CSS v4 | Utilidades rápidas, dark mode automático |
| Animaciones | Framer Motion | Transiciones suaves entre pantallas |
| Móvil | Capacitor 6 | Web → APK nativa con acceso a APIs de Android |
| Auth | Firebase Authentication | Gratis, seguro, sin backend propio |
| Base de datos | Cloud Firestore | NoSQL en tiempo real, plan Spark gratis |
| IA | Gemini 1.5 Flash | 15 req/min gratis, mensajes contextuales |
| Build | Vite 5 | Builds rápidos para web y móvil |

---

## Requisitos previos

- **Node.js** 20 o superior
- **Android Studio** Hedgehog (2023.1.1) o superior
- **Java JDK** 17
- **Android SDK** API 24+ (Android 7.0+)
- Cuenta de **Firebase** (gratuita en plan Spark)
- API Key de **Google AI Studio** (gratuita)

---

## Instalación y configuración

### 1. Clonar e instalar dependencias

```bash
git clone https://github.com/tu-usuario/smokefree.git
cd smokefree
npm install
```

### 2. Configurar Firebase

1. Ir a [https://console.firebase.google.com](https://console.firebase.google.com)
2. Crear un proyecto (plan Spark — **gratis**)
3. En **Authentication** → Métodos de inicio de sesión → habilitar **Correo/Contraseña**
4. En **Firestore Database** → Crear base de datos → modo producción
5. Ir a Configuración del proyecto → Tus apps → agregar app **Web**
6. Copiar el objeto `firebaseConfig`

### 3. Configurar Gemini API

1. Ir a [https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
2. Crear una nueva API key (gratis — 15 req/min, 1M tokens/día)

### 4. Crear el archivo `.env`

```bash
cp .env.example .env
```

Completar con tus valores:

```env
VITE_FIREBASE_API_KEY=tu_api_key_de_firebase
VITE_FIREBASE_AUTH_DOMAIN=tu-proyecto.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=tu-proyecto
VITE_FIREBASE_STORAGE_BUCKET=tu-proyecto.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=1:123:web:abc

VITE_GEMINI_API_KEY=tu_api_key_de_gemini
```

### 5. Aplicar reglas de Firestore

En la consola de Firebase, ir a **Firestore → Reglas** y pegar el contenido de `firestore.rules`.

---

## Compilar la APK con Android Studio

### Paso 1: Build web

```bash
npm run build
```

Esto genera la carpeta `dist/` con la app web compilada.

### Paso 2: Sincronizar con Capacitor

```bash
# Primera vez — agregar la plataforma Android
npm run cap:add

# Cada vez que cambies código — sincronizar
npm run cap:sync
```

Esto copia `dist/` al proyecto Android y actualiza los plugins nativos.

### Paso 3: Abrir en Android Studio

```bash
npm run cap:open
```

Android Studio se abre automáticamente con el proyecto `android/`.

### Paso 4: Generar APK en Android Studio

1. Menú **Build → Build Bundle(s) / APK(s) → Build APK(s)**
2. Esperar la compilación (primera vez ~5 minutos)
3. Click en **"locate"** cuando aparezca la notificación
4. La APK está en: `android/app/build/outputs/apk/debug/app-debug.apk`

### Paso 5: Instalar en el dispositivo

**Via Android Studio:**
Conectar el teléfono por USB con depuración USB activada → click en ▶️

**Via ADB:**
```bash
adb install android/app/build/outputs/apk/debug/app-debug.apk
```

**Manualmente:**
Copiar el `.apk` al teléfono y abrirlo (requiere habilitar "fuentes desconocidas")

---

## Scripts disponibles

```bash
npm run dev          # Servidor de desarrollo local (localhost:3000)
npm run build        # Build de producción (genera dist/)
npm run cap:add      # Agregar plataforma Android (solo primera vez)
npm run cap:sync     # Sincronizar web build → proyecto Android
npm run cap:open     # Abrir Android Studio
npm run cap:run      # Compilar y ejecutar en dispositivo/emulador conectado
npm run lint         # Verificar tipos TypeScript
```

---

## Estructura de datos en Firestore

```
/users/{uid}
  ├── name: string
  ├── cigarettesPerDay: number
  ├── packPrice: number
  ├── cigarettesPerPack: number
  ├── sleepTime: string ("HH:MM")
  ├── wakeTime: string ("HH:MM")
  ├── monthsToQuit: number
  ├── planStartDate: string ("YYYY-MM-DD")
  └── createdAt: Timestamp

/users/{uid}/logs/{logId}
  ├── timestamp: Timestamp
  ├── status: "controlled" | "early" | "first"
  ├── savings: number
  └── date: string ("YYYY-MM-DD")
```

---

## Cómo funciona la IA motivacional

Cada vez que el usuario registra un cigarrillo, la app:

1. Determina el **contexto** (éxito, desliz, mañana, tarde, noche)
2. Calcula estadísticas actuales (días en el plan, ahorro total, progreso %)
3. Construye un prompt específico para Gemini con instrucciones detalladas
4. Recibe un mensaje único y personalizado (máx. 80 palabras)
5. Muestra el mensaje en la interfaz con una animación suave

Si la API no está disponible (sin internet, límite alcanzado), la app usa mensajes de fallback contextualizados.

---

## Costos

| Servicio | Plan | Costo |
|---------|------|-------|
| Firebase Authentication | Spark (gratuito) | $0 — hasta 50,000 usuarios/mes |
| Cloud Firestore | Spark (gratuito) | $0 — 1 GB almacenamiento, 50K lecturas/día |
| Gemini 1.5 Flash | API gratuita | $0 — 15 req/min, 1M tokens/día |
| **Total** | | **$0** |

---

## Seguridad

- Las reglas de Firestore garantizan que cada usuario solo puede leer/escribir sus propios datos
- Las API keys de Firebase son públicas por diseño (están protegidas por las reglas de seguridad)
- La API key de Gemini **nunca** debe exponerse en producción — usar un proxy backend en ese caso
- Todas las contraseñas las maneja Firebase (nunca se guardan en la app)

---

## Solución de problemas frecuentes

**`npx cap add android` falla con error de Gradle**
→ Asegúrate de tener Android Studio instalado con SDK 34 y Java JDK 17

**La app en Android muestra pantalla en blanco**
→ Ejecutar `npm run build && npm run cap:sync` antes de abrir Android Studio

**Error "Firebase: No Firebase App '[DEFAULT]'"**
→ Verificar que el archivo `.env` existe y tiene todas las variables completas

**Gemini no genera mensajes**
→ Verificar que `VITE_GEMINI_API_KEY` en `.env` es válida y no excedió el límite gratuito

**Android Studio no encuentra el dispositivo**
→ Activar depuración USB en el teléfono: Ajustes → Acerca del teléfono → tocar "Número de compilación" 7 veces

---

## Licencia

MIT — libre para uso personal y comercial.
