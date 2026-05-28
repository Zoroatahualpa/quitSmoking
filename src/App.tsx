/* ============================================================
   ARCHIVO: App.tsx
   
   ¿QUÉ ES TSX?
   TSX es TypeScript + JSX. JSX es una extensión de JavaScript
   que nos permite escribir HTML dentro del código JavaScript.
   
   En Python normal harías:
     print("<div>Hola</div>")
   
   En JSX puedes escribir directamente:
     return <div>Hola</div>
   
   Parece raro al principio, pero es muy poderoso porque puedes
   mezclar lógica (variables, condiciones) con el diseño visual.
   ============================================================ */

// ============================================================
// SECCIÓN 1: IMPORTACIONES
// En Python: from modulo import cosa
// En TypeScript/React: import { cosa } from 'modulo'
// ============================================================

// "React" es la librería principal. useState y useEffect son
// "hooks" (herramientas especiales de React, explicados abajo).
// useMemo es para cálculos que no queremos repetir innecesariamente.
import React, { useState, useEffect, useMemo } from 'react';

// Íconos de la librería Lucide React.
// Cada uno es un componente que dibuja un SVG (imagen vectorial).
import { 
  Cigarette,      // ícono de cigarrillo
  Timer,          // ícono de reloj/temporizador
  TrendingDown,   // ícono de flecha bajando
  Wallet,         // ícono de billetera
  Clock,          // ícono de reloj
  Moon,           // ícono de luna (modo oscuro)
  Sun,            // ícono de sol (modo claro)
  CheckCircle2,   // ícono de check en círculo
  AlertCircle,    // ícono de alerta
  ChevronRight,   // ícono de flecha derecha
  RotateCcw,      // ícono de reiniciar
  Trophy,         // ícono de trofeo (nuevo)
  Target,         // ícono de objetivo (nuevo)
  Calendar,       // ícono de calendario (nuevo)
  TrendingUp,     // ícono tendencia arriba (nuevo)
} from 'lucide-react';

// Librería de animaciones. "motion" es el componente animado,
// "AnimatePresence" permite animar cuando un elemento desaparece.
import { motion, AnimatePresence } from 'motion/react';

// Importamos nuestros tipos definidos en types.ts
// El tipo nos ayuda a no cometer errores al crear objetos
import { UserData, CigaretteLog, AppState } from './types';

// ============================================================
// SECCIÓN 2: CONSTANTES
// Las constantes son valores que no cambian nunca.
// Convención: se escriben en MAYÚSCULAS_CON_GUIONES
// ============================================================

// Llave con la que guardamos los datos en localStorage.
// localStorage es como un pequeño archivo de texto en el navegador
// donde podemos guardar y leer datos entre sesiones.
const STORAGE_KEY = 'smokefree_app_state_v2';

// ============================================================
// SECCIÓN 3: FUNCIONES DE UTILIDAD (HELPERS)
// Funciones pequeñas que hacen una sola cosa bien.
// ============================================================

/*
  Obtiene la fecha de hoy como string en formato "YYYY-MM-DD".
  Ejemplo: "2024-03-15"
  
  Usamos esto para comparar si el día cambió y resetear el estado.
  new Date() = crear objeto fecha con la fecha/hora actual
  toISOString() = convertir a texto "2024-03-15T14:30:00.000Z"
  split('T')[0] = quedarnos solo con "2024-03-15" (antes de la T)
*/
const getTodayString = (): string => {
  return new Date().toISOString().split('T')[0];
};

/*
  Calcula la meta de cigarrillos para un día específico,
  basándose en el plan de reducción gradual.
  
  LÓGICA: Si quieres dejar de fumar en X meses, cada día
  fumamos un poco menos. Empezamos en 'cigarettesPerDay'
  y llegamos a 0 al final del plan.
  
  Parámetros:
    - userData: los datos del usuario
    - startDate: fecha en que comenzó el plan
  Retorna: número de cigarrillos permitidos hoy
*/
const calculateDailyTarget = (userData: UserData, startDate: string): number => {
  const start = new Date(startDate);
  const today = new Date();
  
  // Diferencia en días: cuántos días llevamos en el plan
  const daysElapsed = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  
  // Total de días del plan
  const totalDays = userData.monthsToQuit * 30;
  
  // Si ya pasó el plazo, la meta es 0
  if (daysElapsed >= totalDays) return 0;
  
  // Reducción lineal: cada día bajamos una fracción del total
  // Ejemplo: 20 cigarrillos, plan de 6 meses (180 días)
  // Día 1: 20, Día 90: 10, Día 180: 0
  const reduction = (userData.cigarettesPerDay / totalDays) * daysElapsed;
  return Math.max(0, Math.round(userData.cigarettesPerDay - reduction));
};

// ============================================================
// SECCIÓN 4: COMPONENTE PRINCIPAL - App
//
// En React, un "componente" es una función que retorna JSX (HTML).
// Es el bloque fundamental de construcción, como una clase en Python.
//
// El componente App es el "padre" de todos los demás.
// Tiene el estado (datos) y se los pasa a los "hijos".
// ============================================================
export default function App() {
  
  // ----------------------------------------------------------
  // useState: EL CORAZÓN DE REACT
  //
  // useState es un "hook" (gancho). Nos permite tener datos
  // que, cuando cambian, hacen que React re-dibuje la pantalla.
  //
  // Sintaxis: const [valor, setValor] = useState(valorInicial)
  //   - "valor": el dato actual (solo lectura)
  //   - "setValor": función para cambiar el dato
  //   - "valorInicial": qué valor tiene al comenzar
  //
  // En Python sería como tener una variable especial que,
  // al cambiarla, automáticamente actualiza la UI.
  // ----------------------------------------------------------
  
  /*
    El estado principal de la app.
    La función que pasamos a useState se llama "inicializador perezoso"
    (lazy initializer). Solo se ejecuta UNA VEZ al cargar la app.
    
    Primero intenta cargar los datos guardados del localStorage.
    Si no hay datos, crea un estado inicial vacío.
  */
  const [state, setState] = useState<AppState>(() => {
    // Intentar cargar datos guardados
    const saved = localStorage.getItem(STORAGE_KEY);
    
    if (saved) {
      try {
        // JSON.parse convierte el texto guardado en un objeto JavaScript
        // Es como json.loads() en Python
        const parsed = JSON.parse(saved);
        
        if (parsed.userData) {
          // -------------------------------------------------------
          // FIX #1: RESETEO AUTOMÁTICO AL CAMBIAR DE DÍA
          //
          // Comparamos la fecha guardada con la fecha de hoy.
          // Si son distintas, es un nuevo día → reseteamos los logs.
          // -------------------------------------------------------
          const today = getTodayString();
          
          if (parsed.lastResetDate !== today) {
            // Es un nuevo día: limpiamos los contadores diarios
            // pero MANTENEMOS los datos del usuario (userData)
            return {
              ...parsed,              // Copiamos todo lo guardado
              isAwake: false,          // Hay que volver a presionar "Desperté"
              wakeTimeReal: null,      // Se resetea la hora real de despertar
              firstCigaretteTime: null,
              nextCigaretteTime: null,
              logs: [],               // Limpiamos el registro del día
              currentDayCigarettes: 0, // Reiniciamos el contador
              lastResetDate: today,    // Actualizamos la fecha
              // Recalculamos la meta diaria para hoy
              dailyTarget: parsed.userData 
                ? calculateDailyTarget(parsed.userData, parsed.planStartDate || today)
                : parsed.userData?.cigarettesPerDay || 0,
            };
          }
          
          // Si es el mismo día, cargar el estado tal como estaba
          return parsed;
        }
      } catch (error) {
        // Si hubo un error al leer los datos (ej: datos corruptos),
        // ignoramos el error y creamos un estado limpio.
        // En Python sería: except json.JSONDecodeError:
        console.error('Error al leer datos guardados:', error);
      }
    }
    
    // Estado inicial cuando no hay datos guardados (primera vez)
    return {
      userData: null,
      isAwake: false,
      wakeTimeReal: null,
      firstCigaretteTime: null,
      nextCigaretteTime: null,
      logs: [],
      currentDayCigarettes: 0,
      theme: 'light',
      lastResetDate: getTodayString(),
      dailyTarget: 0,
    };
  });

  // Estado para el tiempo actual (se actualiza cada segundo)
  // Esto es lo que hace que el temporizador "cuente" en tiempo real
  const [currentTime, setCurrentTime] = useState(Date.now());
  
  // Estado para la fecha de inicio del plan
  // Guardamos esto separado para poder calcular la reducción gradual
  const [planStartDate, setPlanStartDate] = useState<string>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return parsed.planStartDate || getTodayString();
      } catch { return getTodayString(); }
    }
    return getTodayString();
  });

  // ----------------------------------------------------------
  // useEffect: EFECTOS SECUNDARIOS
  //
  // useEffect ejecuta código cuando algo cambia.
  // Es como agregar "listeners" o "observadores" en Python.
  //
  // Sintaxis: useEffect(() => { código }, [dependencias])
  // - El código se ejecuta cuando cambian las dependencias
  // - Si las dependencias están vacías [], se ejecuta solo una vez
  // ----------------------------------------------------------

  /*
    Efecto #1: Sincronizar el tema con el DOM.
    
    Cuando el tema cambia (light/dark), necesitamos agregar o
    quitar la clase "dark" del elemento <html>.
    Tailwind usa esta clase para saber qué colores mostrar.
    
    document.documentElement = el elemento <html>
    classList = la lista de clases CSS del elemento
    .add('dark') = agrega la clase "dark"
    .remove('dark') = quita la clase "dark"
  */
  useEffect(() => {
    const html = document.documentElement;
    
    if (state.theme === 'dark') {
      html.classList.add('dark');
      // FIX OPERA: También aplicamos el color directamente al estilo inline
      // para que funcione en todos los navegadores sin excepción
      html.style.backgroundColor = '#09090b';
      document.body.style.backgroundColor = '#09090b';
    } else {
      html.classList.remove('dark');
      html.style.backgroundColor = '#fafafa';
      document.body.style.backgroundColor = '#fafafa';
    }
  }, [state.theme]); // Solo re-ejecutar cuando state.theme cambie
  
  /*
    Efecto #2: Guardar estado en localStorage.
    
    Cada vez que el estado cambia, lo guardamos.
    JSON.stringify convierte el objeto a texto guardable.
    Es como json.dumps() en Python.
  */
  useEffect(() => {
    const dataToSave = { ...state, planStartDate };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToSave));
  }, [state, planStartDate]);
  
  /*
    Efecto #3: El reloj.
    
    setInterval ejecuta una función repetidamente cada X milisegundos.
    Aquí actualizamos currentTime cada 1000ms (1 segundo).
    
    La función de retorno (return () => clearInterval) es la
    "limpieza": cuando el componente se desmonta, detenemos el reloj
    para no desperdiciar recursos. Es como thread.stop() en Python.
  */
  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(interval); // Limpieza al desmontar
  }, []);

  // ----------------------------------------------------------
  // useMemo: CÁLCULOS COSTOSOS MEMORRIZADOS
  //
  // useMemo evita recalcular valores si sus dependencias no cambiaron.
  // Es una optimización de rendimiento.
  // En Python sería como @functools.lru_cache
  // ----------------------------------------------------------
  
  /*
    Calcula las estadísticas de progreso total del plan.
    Solo recalcula cuando cambia el estado o la fecha de inicio.
  */
  const progressStats = useMemo(() => {
    if (!state.userData) return null;
    
    const today = new Date();
    const start = new Date(planStartDate);
    const daysElapsed = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    const totalDays = state.userData.monthsToQuit * 30;
    const progressPercent = Math.min(100, Math.round((daysElapsed / totalDays) * 100));
    
    const costPerCig = state.userData.packPrice / state.userData.cigarettesPerPack;
    const dailySavings = state.logs.reduce((acc, log) => acc + log.savings, 0);
    
    // Ahorro mensual estimado basado en la reducción actual
    const currentTarget = calculateDailyTarget(state.userData, planStartDate);
    const cigsSaved = state.userData.cigarettesPerDay - currentTarget;
    const monthlySavings = cigsSaved * costPerCig * 30;
    
    return {
      daysElapsed,
      totalDays,
      progressPercent,
      dailySavings,
      monthlySavings,
      currentTarget,
      cigsSaved,
    };
  }, [state, planStartDate]);

  // ============================================================
  // MANEJADORES DE EVENTOS (EVENT HANDLERS)
  //
  // Son funciones que se ejecutan cuando el usuario hace algo:
  // hacer click, escribir texto, etc.
  // En React las nombramos con el prefijo "handle".
  // ============================================================

  /*
    Resetea la app completamente (borra todo y vuelve al onboarding).
    window.confirm muestra un diálogo de confirmación nativo.
  */
  const resetApp = () => {
    if (window.confirm('¿Estás seguro de que quieres reiniciar todos los datos?')) {
      localStorage.removeItem(STORAGE_KEY);
      setState({
        userData: null,
        isAwake: false,
        wakeTimeReal: null,
        firstCigaretteTime: null,
        nextCigaretteTime: null,
        logs: [],
        currentDayCigarettes: 0,
        theme: state.theme, // Mantenemos el tema elegido
        lastResetDate: getTodayString(),
        dailyTarget: 0,
      });
    }
  };

  /*
    Alterna entre modo claro y oscuro.
    
    setState con función: cuando necesitas el valor anterior
    para calcular el nuevo, pasas una función en vez de un valor.
    Es más seguro en React porque garantiza que tienes el estado
    más actualizado.
    
    El operador ternario: condición ? valor_si_true : valor_si_false
    Es como: if theme == 'light': 'dark' else: 'light' en Python
  */
  const toggleTheme = () => {
    setState(prev => ({
      ...prev, // Spread operator: copia todas las propiedades anteriores
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  };

  /*
    Recibe los datos del formulario de onboarding y los guarda.
    También inicializa la meta diaria para hoy.
  */
  const handleOnboarding = (data: UserData) => {
    const today = getTodayString();
    setPlanStartDate(today);
    setState(prev => ({
      ...prev,
      userData: data,
      dailyTarget: data.cigarettesPerDay, // El primer día: meta = consumo actual
      lastResetDate: today,
    }));
  };

  /*
    Registra que el usuario se despertó.
    Guarda el timestamp real (momento exacto en que presionó el botón).
  */
  const handleWakeUp = () => {
    if (!state.userData) return;
    
    setState(prev => ({
      ...prev,
      isAwake: true,
      wakeTimeReal: Date.now(),
      // Calculamos la meta para hoy en el momento de despertar
      dailyTarget: calculateDailyTarget(state.userData!, planStartDate),
    }));
  };

  /*
    Calcula el intervalo entre cigarrillos en MINUTOS.
    
    Algoritmo:
    1. Obtenemos la hora real de despertar
    2. Obtenemos la hora configurada de dormir
    3. Calculamos cuántos minutos hay entre despertar y dormir
    4. Dividimos ese tiempo entre la meta de cigarrillos del día
    
    Esto distribuye los cigarrillos uniformemente a lo largo del día.
  */
  const calculateInterval = (userData: UserData, wakeTime: number): number => {
    // Desestructuración: extraer valores de un array directamente a variables
    // En Python: sleep_h, sleep_m = userData.sleepTime.split(':')
    const [sleepH, sleepM] = userData.sleepTime.split(':').map(Number);
    const sleepMinutes = sleepH * 60 + sleepM;
    
    // -------------------------------------------------------
    // BUG FIX: Usamos la hora CONFIGURADA de despertar (ej: "07:00")
    // en vez de la hora real en que el usuario presionó "Desperté".
    //
    // El problema anterior:
    //   wakeTime = timestamp de cuando presionó el botón (ej: 7:43 PM)
    //   → calculaba solo 3 horas activas → intervalos de 10 min
    //
    // La solución:
    //   userData.wakeTime = "07:00" (lo que configuró en el onboarding)
    //   → calcula correctamente las 16 horas activas del día
    //
    // wakeTime (el parámetro) ya no se usa para los minutos,
    // solo lo conservamos por si en el futuro queremos hacer algo con él.
    // -------------------------------------------------------
    const [wakeH, wakeM] = userData.wakeTime.split(':').map(Number);
    const wakeMinutes = wakeH * 60 + wakeM;

    // Calcular minutos activos totales (manejar el caso de dormir pasada la medianoche)
    let totalActiveMinutes: number;
    if (sleepMinutes > wakeMinutes) {
      totalActiveMinutes = sleepMinutes - wakeMinutes;
    } else {
      // Si la hora de dormir es antes de despertar, cruza la medianoche
      // 1440 = minutos en un día (24 * 60)
      totalActiveMinutes = (1440 - wakeMinutes) + sleepMinutes;
    }

    // Usamos la meta del día (dailyTarget) en vez del máximo total
    const target = state.dailyTarget > 0 ? state.dailyTarget : userData.cigarettesPerDay;
    return totalActiveMinutes / target;
  };

  /*
    Registra que el usuario fumó un cigarrillo.
    
    isEarly: true si fumó antes de que terminara el tiempo de espera
  */
  const handleSmoke = (isEarly: boolean = false) => {
    if (!state.userData) return;

    const now = Date.now();
    const isFirst = state.logs.length === 0; // ¿Es el primero del día?
    const costPerCigarette = state.userData.packPrice / state.userData.cigarettesPerPack;
    
    /*
      Creamos un nuevo objeto CigaretteLog.
      Math.random().toString(36).substr(2, 9) genera un ID único corto.
      .toString(36) convierte el número a base 36 (letras + números).
    */
    const newLog: CigaretteLog = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: now,
      // Determinar el estado: primer cigarrillo, adelantado, o controlado
      status: isFirst ? 'first' : (isEarly ? 'early' : 'controlled'),
      // Si fumó antes de tiempo, no cuenta como ahorro
      savings: (isEarly || isFirst) ? 0 : costPerCigarette,
    };

    // Calcular cuándo puede fumar el SIGUIENTE cigarrillo
    let nextTime: number | null = null;
    const interval = calculateInterval(state.userData, state.wakeTimeReal || now);
    nextTime = now + interval * 60000; // 60000 ms = 1 minuto

    // Actualizar el estado con el nuevo log y el próximo tiempo
    setState(prev => ({
      ...prev,
      firstCigaretteTime: isFirst ? now : prev.firstCigaretteTime,
      nextCigaretteTime: nextTime,
      logs: [...prev.logs, newLog], // Spread: crear nueva lista con el log agregado
      currentDayCigarettes: prev.currentDayCigarettes + 1,
    }));
  };

  // ============================================================
  // RENDERIZADO CONDICIONAL
  //
  // En React, podemos mostrar diferentes cosas según el estado.
  // Si no hay userData (usuario nuevo), mostramos el Onboarding.
  // Si hay userData, mostramos la app principal.
  // ============================================================

  // Si el usuario no ha configurado sus datos, mostrar el formulario inicial
  if (!state.userData) {
    return <Onboarding onComplete={handleOnboarding} />;
  }

  // ============================================================
  // RETURN: EL JSX (LA INTERFAZ VISUAL)
  //
  // Todo lo que está dentro del return es JSX: HTML mezclado con
  // expresiones JavaScript encerradas en llaves {}.
  //
  // Reglas importantes de JSX vs HTML:
  // - class="" en HTML → className="" en JSX (porque 'class' es
  //   palabra reservada en JavaScript)
  // - style="" en HTML → style={{}} en JSX (objeto de estilos)
  // - Los elementos deben cerrarse siempre: <br /> no <br>
  // ============================================================
  return (
    // El elemento raíz: toda la app vive aquí
    // Las clases de Tailwind definen el fondo y comportamiento visual
    <div 
      className="min-h-screen transition-colors duration-300 pb-20"
      style={{ backgroundColor: state.theme === 'dark' ? '#09090b' : '#fafafa' }}
    >
      
      {/* HEADER: barra superior fija */}
      {/* sticky top-0 z-10 = se queda pegada arriba al hacer scroll */}
      <header 
        className="border-b px-6 py-4 sticky top-0 z-10 flex justify-between items-center transition-colors duration-300"
        style={{ 
          backgroundColor: state.theme === 'dark' ? '#18181b' : '#ffffff',
          borderColor: state.theme === 'dark' ? '#27272a' : '#e4e4e7'
        }}
      >
        <div>
          <h1 className={`text-xl font-bold ${state.theme === 'dark' ? 'text-zinc-100' : 'text-zinc-900'}`}>
            SmokeFree
          </h1>
          <p className={`text-xs ${state.theme === 'dark' ? 'text-zinc-400' : 'text-zinc-500'}`}>
            Hola, {state.userData.name} 👋
          </p>
        </div>
        
        {/* Botones de acción del header */}
        <div className="flex items-center gap-2">
          
          {/* Botón para alternar el tema */}
          <button 
            onClick={toggleTheme}
            className={`p-2 rounded-xl transition-colors ${
              state.theme === 'dark' 
                ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800' 
                : 'text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100'
            }`}
            title={state.theme === 'light' ? 'Modo oscuro' : 'Modo claro'}
          >
            {/* Operador ternario para mostrar ícono según el tema */}
            {state.theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
          </button>
          
          {/* Botón para reiniciar la app */}
          <button 
            onClick={resetApp}
            className={`p-2 rounded-xl transition-colors ${
              state.theme === 'dark' 
                ? 'text-zinc-400 hover:text-red-400 hover:bg-zinc-800' 
                : 'text-zinc-400 hover:text-red-500 hover:bg-zinc-100'
            }`}
            title="Reiniciar aplicación"
          >
            <RotateCcw size={20} />
          </button>
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL */}
      {/* max-w-md = ancho máximo para que se vea bien en móvil y desktop */}
      {/* mx-auto = centrar horizontalmente */}
      <main className="max-w-md mx-auto p-6 space-y-6">
        
        {/* ================================================
            SECCIÓN: BANNER DE META REDUCIDA
            Solo se muestra si la meta del día es menor
            al máximo del usuario (plan activo)
            ================================================ */}
        {state.dailyTarget < state.userData.cigarettesPerDay && (
          // motion.div es un div animado de Framer Motion
          // initial: estado inicial antes de aparecer
          // animate: estado final al que llega
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`rounded-2xl p-4 border flex items-center gap-3 ${
              state.theme === 'dark'
                ? 'bg-emerald-900/20 border-emerald-800/30'
                : 'bg-emerald-50 border-emerald-200'
            }`}
          >
            <Target className="text-emerald-500 shrink-0" size={20} />
            <div>
              <p className={`text-sm font-semibold ${
                state.theme === 'dark' ? 'text-emerald-400' : 'text-emerald-800'
              }`}>
                Plan de reducción activo
              </p>
              <p className={`text-xs ${
                state.theme === 'dark' ? 'text-emerald-500' : 'text-emerald-600'
              }`}>
                Hoy tu meta es {state.dailyTarget} cigarrillo{state.dailyTarget !== 1 ? 's' : ''}
                {' '}(bajaste de {state.userData.cigarettesPerDay})
              </p>
            </div>
          </motion.div>
        )}

        {/* ================================================
            SECCIÓN: TARJETAS DE ESTADÍSTICAS
            Grid de 2 columnas para mostrar métricas rápidas
            ================================================ */}
        <div className="grid grid-cols-2 gap-4">
          
          {/* Ahorro del día */}
          <StatCard 
            icon={<Wallet className="text-emerald-500" size={20} />}
            label="Ahorro Hoy"
            value={`$${state.logs.reduce((acc, log) => acc + log.savings, 0).toFixed(2)}`}
            theme={state.theme}
          />
          
          {/* Conteo: fumados / meta */}
          <StatCard 
            icon={<TrendingDown className="text-blue-500" size={20} />}
            label="Cigarrillos"
            value={`${state.logs.length} / ${state.dailyTarget || state.userData.cigarettesPerDay}`}
            theme={state.theme}
          />
        </div>

        {/* ================================================
            SECCIÓN: ÁREA DE ACCIÓN PRINCIPAL
            El centro de la app: el temporizador y los botones
            ================================================ */}
        <div 
          className="rounded-3xl p-8 shadow-sm border flex flex-col items-center text-center space-y-6 transition-colors duration-300"
          style={{ 
            backgroundColor: state.theme === 'dark' ? '#18181b' : '#ffffff',
            borderColor: state.theme === 'dark' ? '#27272a' : '#f4f4f5'
          }}
        >
          {/* 
            RENDERIZADO CONDICIONAL CON OPERADOR TERNARIO:
            Si NO está despierto → mostrar botón de despertar
            Si SÍ está despierto → mostrar temporizador y botones
          */}
          {!state.isAwake ? (
            // Estado: dormido / sin iniciar
            <>
              {/* Fragment (<></>) agrupa elementos sin agregar un div extra */}
              <div className={`w-20 h-20 rounded-full flex items-center justify-center ${
                state.theme === 'dark' ? 'bg-amber-900/20 text-amber-400' : 'bg-amber-50 text-amber-500'
              }`}>
                <Sun size={40} />
              </div>
              <div>
                <h2 className={`text-2xl font-bold ${state.theme === 'dark' ? 'text-zinc-100' : 'text-zinc-900'}`}>
                  ¿Ya despertaste?
                </h2>
                <p className={`mt-1 ${state.theme === 'dark' ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  Registra tu hora de despertar para iniciar el control de hoy.
                </p>
                {/* Mostramos la meta de hoy antes de iniciar */}
                <p className={`mt-2 text-sm font-medium ${
                  state.theme === 'dark' ? 'text-zinc-300' : 'text-zinc-700'
                }`}>
                  Meta de hoy: {state.dailyTarget || state.userData.cigarettesPerDay} cigarrillos
                </p>
              </div>
              <button 
                onClick={handleWakeUp}
                className={`w-full py-4 rounded-2xl font-semibold transition-all active:scale-95 ${
                  state.theme === 'dark' 
                    ? 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200' 
                    : 'bg-zinc-900 text-white hover:bg-zinc-800'
                }`}
              >
                DESPERTÉ
              </button>
            </>
          ) : (
            // Estado: despierto, temporizador activo
            <>
              {/* Componente del temporizador (definido más abajo) */}
              <TimerDisplay 
                nextTime={state.nextCigaretteTime} 
                currentTime={currentTime} 
                isFirst={state.logs.length === 0}
                theme={state.theme}
              />
              
              {/* Botones de acción */}
              <div className="w-full space-y-3">
                
                {/* Botón principal: registrar cigarrillo */}
                <button 
                  onClick={() => handleSmoke(
                    // Determinar si es "adelantado": si hay un próximo tiempo Y el tiempo actual es menor
                    state.nextCigaretteTime ? currentTime < state.nextCigaretteTime : false
                  )}
                  className={`w-full py-4 rounded-2xl font-semibold transition-all active:scale-95 flex items-center justify-center gap-2 ${
                    state.theme === 'dark' 
                      ? 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200' 
                      : 'bg-zinc-900 text-white hover:bg-zinc-800'
                  }`}
                >
                  <Cigarette size={20} />
                  {state.logs.length === 0 ? 'PRIMER CIGARRILLO' : 'FUMÉ'}
                </button>
                
                {/* Botón secundario: "no pude esperar" (solo visible si hay tiempo activo) */}
                {state.nextCigaretteTime && currentTime < state.nextCigaretteTime && (
                  <button 
                    onClick={() => handleSmoke(true)}
                    className={`w-full py-3 font-medium transition-colors text-sm ${
                      state.theme === 'dark' ? 'text-zinc-400 hover:text-red-400' : 'text-zinc-500 hover:text-red-500'
                    }`}
                  >
                    No pude esperar (Fumé antes)
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* ================================================
            SECCIÓN: REGISTRO DEL DÍA
            Lista de todos los cigarrillos registrados hoy
            ================================================ */}
        <div className="space-y-4">
          <h3 className={`font-bold flex items-center gap-2 ${
            state.theme === 'dark' ? 'text-zinc-100' : 'text-zinc-900'
          }`}>
            <Clock size={18} />
            Registro de hoy
          </h3>
          
          <div className="space-y-2">
            {/* 
              Renderizado condicional: si no hay logs, mostramos mensaje vacío
              Si hay logs, los mostramos en lista invertida (más reciente primero)
            */}
            {state.logs.length === 0 ? (
              <div className={`text-center py-8 text-sm italic ${
                state.theme === 'dark' ? 'text-zinc-500' : 'text-zinc-400'
              }`}>
                Aún no hay registros para hoy.
              </div>
            ) : (
              /*
                .slice() crea una copia del array (para no modificar el original)
                .reverse() invierte el orden (más reciente primero)
                .map() transforma cada elemento en JSX
                
                En Python sería: [render_log(log) for log in reversed(logs)]
                
                IMPORTANTE: cada elemento en una lista JSX necesita una
                prop "key" única. React la usa para actualizar eficientemente.
              */
              state.logs.slice().reverse().map((log) => (
                <motion.div 
                  key={log.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={`p-4 rounded-2xl border flex items-center justify-between transition-colors duration-300 ${
                    state.theme === 'dark' 
                      ? 'bg-zinc-900 border-zinc-800' 
                      : 'bg-white border-zinc-100'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {/* Ícono con color según el estado del log */}
                    <div className={`p-2 rounded-full ${
                      log.status === 'controlled' 
                        ? (state.theme === 'dark' ? 'bg-emerald-900/20 text-emerald-400' : 'bg-emerald-50 text-emerald-500')
                        : log.status === 'first' 
                          ? (state.theme === 'dark' ? 'bg-blue-900/20 text-blue-400' : 'bg-blue-50 text-blue-500')
                          : (state.theme === 'dark' ? 'bg-red-900/20 text-red-400' : 'bg-red-50 text-red-500')
                    }`}>
                      {log.status === 'controlled' ? <CheckCircle2 size={16} /> : 
                       log.status === 'first' ? <Sun size={16} /> : <AlertCircle size={16} />}
                    </div>
                    <div>
                      {/* Texto descriptivo del estado */}
                      <p className={`text-sm font-semibold ${
                        state.theme === 'dark' ? 'text-zinc-100' : 'text-zinc-900'
                      }`}>
                        {log.status === 'controlled' ? 'Controlado' : 
                         log.status === 'first' ? 'Primer cigarrillo' : 'Adelantado'}
                      </p>
                      {/* Hora formateada (ej: "14:30") */}
                      <p className={`text-xs ${state.theme === 'dark' ? 'text-zinc-500' : 'text-zinc-400'}`}>
                        {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                  
                  {/* Ahorro del cigarrillo */}
                  <div className="text-right">
                    <p className={`text-sm font-bold ${
                      log.savings > 0 
                        ? (state.theme === 'dark' ? 'text-emerald-400' : 'text-emerald-600')
                        : (state.theme === 'dark' ? 'text-zinc-500' : 'text-zinc-400')
                    }`}>
                      {log.savings > 0 ? `+$${log.savings.toFixed(2)}` : '$0.00'}
                    </p>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </div>

        {/* ================================================
            SECCIÓN: PLAN DE REDUCCIÓN Y PROYECCIÓN
            Muestra el progreso y los ahorros proyectados
            ================================================ */}
        <div 
          className="text-white rounded-3xl p-6 space-y-4 overflow-hidden relative transition-colors duration-300"
          style={{ backgroundColor: state.theme === 'dark' ? '#27272a' : '#18181b' }}
        >
          <div className="relative z-10">
            <h3 className="font-bold flex items-center gap-2">
              <TrendingDown size={18} />
              Plan de Reducción
            </h3>
            <p className="text-zinc-400 text-xs mt-1">
              Basado en tu meta de {state.userData.monthsToQuit} meses.
            </p>
            
            {/* Barra de progreso del plan */}
            {progressStats && (
              <div className="mt-3">
                <div className="flex justify-between text-xs text-zinc-400 mb-1">
                  <span>Día {progressStats.daysElapsed} de {progressStats.totalDays}</span>
                  <span>{progressStats.progressPercent}% completado</span>
                </div>
                {/* Barra visual de progreso */}
                <div className="w-full bg-zinc-700 rounded-full h-2">
                  <div 
                    className="bg-emerald-500 h-2 rounded-full transition-all duration-500"
                    style={{ width: `${progressStats.progressPercent}%` }}
                  />
                </div>
              </div>
            )}
            
            {/* Grid de estadísticas económicas */}
            <div className="mt-4 grid grid-cols-2 gap-4">
              <div className="bg-white/10 rounded-2xl p-3">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">Ahorro Mensual</p>
                <p className="text-lg font-bold">
                  ${((state.userData.packPrice / state.userData.cigarettesPerPack) * state.userData.cigarettesPerDay * 30).toFixed(0)}
                </p>
              </div>
              <div className="bg-white/10 rounded-2xl p-3">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">Ahorro Anual</p>
                <p className="text-lg font-bold">
                  ${((state.userData.packPrice / state.userData.cigarettesPerPack) * state.userData.cigarettesPerDay * 365).toFixed(0)}
                </p>
              </div>
            </div>
            
            {/* Cigarrillos evitados vs el máximo inicial */}
            {progressStats && progressStats.cigsSaved > 0 && (
              <div className="mt-3 bg-white/10 rounded-2xl p-3">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">Reducción Lograda</p>
                <p className="text-base font-bold text-emerald-400">
                  -{progressStats.cigsSaved} cig/día vs tu máximo inicial
                </p>
              </div>
            )}
          </div>
          
          {/* Ícono decorativo de fondo (opacidad baja para que no distraiga) */}
          <div className="absolute -right-4 -bottom-4 opacity-10">
            <Cigarette size={120} />
          </div>
        </div>
        
      </main>
    </div>
  );
}

// ============================================================
// COMPONENTES AUXILIARES (HIJOS)
//
// Son componentes más pequeños que el App usa.
// Cada uno recibe "props" (propiedades) desde el padre.
// Props en React = parámetros de función en Python.
// ============================================================

/*
  COMPONENTE: StatCard
  Muestra una tarjeta de estadística con ícono, etiqueta y valor.
  
  En TypeScript definimos el tipo de las props con una interface.
  Esto nos asegura que nadie llame a StatCard sin los datos correctos.
*/
interface StatCardProps {
  icon: React.ReactNode;  // React.ReactNode = cualquier elemento JSX
  label: string;
  value: string;
  theme: 'light' | 'dark';
}

function StatCard({ icon, label, value, theme }: StatCardProps) {
  return (
    <div 
      className="p-4 rounded-2xl border shadow-sm transition-colors duration-300"
      style={{ 
        backgroundColor: theme === 'dark' ? '#18181b' : '#ffffff',
        borderColor: theme === 'dark' ? '#27272a' : '#f4f4f5'
      }}
    >
      <div className="flex items-center gap-2 mb-1">
        {icon}
        {/* text-[10px]: tamaño de fuente personalizado, 10px */}
        <span className={`text-[10px] font-bold uppercase tracking-wider ${
          theme === 'dark' ? 'text-zinc-500' : 'text-zinc-400'
        }`}>{label}</span>
      </div>
      <p className={`text-xl font-bold ${theme === 'dark' ? 'text-zinc-100' : 'text-zinc-900'}`}>
        {value}
      </p>
    </div>
  );
}

/*
  COMPONENTE: TimerDisplay
  Muestra el temporizador de cuenta regresiva.
  
  Recibe el tiempo objetivo y el tiempo actual, calcula la diferencia
  y la muestra en formato MM:SS o HH:MM:SS.
*/
interface TimerProps {
  nextTime: number | null;
  currentTime: number;
  isFirst: boolean;
  theme: 'light' | 'dark';
}

function TimerDisplay({ nextTime, currentTime, isFirst, theme }: TimerProps) {
  // Si es el primer cigarrillo del día, mostramos un mensaje especial
  if (isFirst) {
    return (
      <div className="py-4">
        <p className={`text-sm ${theme === 'dark' ? 'text-zinc-500' : 'text-zinc-400'}`}>
          Esperando tu primer cigarrillo del día
        </p>
      </div>
    );
  }

  // Si no hay tiempo próximo, no renderizamos nada (null = no mostrar nada en React)
  if (!nextTime) return null;

  // Diferencia entre el próximo tiempo y ahora (en milisegundos)
  const diff = nextTime - currentTime;
  const isOver = diff <= 0; // ¿Ya pasó el tiempo?

  /*
    Función para formatear milisegundos en texto legible "HH:MM:SS" o "MM:SS".
    
    Math.floor: redondear hacia abajo (como int() en Python)
    Math.abs: valor absoluto (para no mostrar negativos)
    padStart(2, '0'): rellenar con ceros a la izquierda ("5" → "05")
  */
  const formatTime = (ms: number): string => {
    const totalSeconds = Math.floor(Math.abs(ms) / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    // Mostrar horas solo si hay horas, para que no sea "0:05:30" cuando es solo "05:30"
    return `${h > 0 ? h + ':' : ''}${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-2">
      <p className={`text-xs font-bold uppercase tracking-widest ${
        theme === 'dark' ? 'text-zinc-500' : 'text-zinc-400'
      }`}>
        {isOver ? '¡PUEDES FUMAR!' : 'TIEMPO PARA EL PRÓXIMO'}
      </p>
      
      {/* El número grande del temporizador */}
      {/* animate-pulse-soft: nuestra animación personalizada del CSS */}
      <div className={`text-5xl font-mono font-bold tracking-tighter ${
        isOver 
          ? 'text-emerald-500 animate-pulse-soft' 
          : (theme === 'dark' ? 'text-zinc-100' : 'text-zinc-900')
      }`}>
        {formatTime(diff)}
      </div>
      
      {/* Hora exacta a la que se puede fumar */}
      {!isOver && (
        <p className={`text-xs ${theme === 'dark' ? 'text-zinc-500' : 'text-zinc-400'}`}>
          Programado para las {new Date(nextTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </p>
      )}
    </div>
  );
}

// ============================================================
// COMPONENTE: Onboarding
//
// El formulario de configuración inicial en 4 pasos.
// Usa AnimatePresence de Framer Motion para animar la
// transición entre pasos (slide horizontal).
// ============================================================
interface OnboardingProps {
  onComplete: (data: UserData) => void; // Función callback que se llama al terminar
}

function Onboarding({ onComplete }: OnboardingProps) {
  // Estado del paso actual (1, 2, 3 o 4)
  const [step, setStep] = useState(1);
  
  // Estado del formulario: todos los datos que vamos recopilando
  // Valores iniciales razonables para que el usuario no tenga que escribir todo
  const [formData, setFormData] = useState<UserData>({
    name: '',
    cigarettesPerDay: 20,
    packPrice: 5.0,
    cigarettesPerPack: 20,
    sleepTime: '23:00',
    wakeTime: '07:00',
    monthsToQuit: 6,
  });

  const next = () => setStep(s => s + 1); // Ir al siguiente paso
  const back = () => setStep(s => s - 1); // Volver al paso anterior

  return (
    <div 
      className="min-h-screen flex flex-col transition-colors duration-300"
      style={{ backgroundColor: '#ffffff' }}
    >
      <div className="p-6 flex-1 max-w-md mx-auto w-full flex flex-col justify-center space-y-8">
        
        {/* Indicador de progreso: barras que se llenan según el paso */}
        <div className="space-y-2">
          <div className="flex gap-1">
            {/* Array.from({length: 4}) crea un array de 4 elementos */}
            {/* Es como range(1, 5) en Python */}
            {[1, 2, 3, 4].map(i => (
              <div 
                key={i} 
                className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                  i <= step ? 'bg-zinc-900' : 'bg-zinc-100'
                }`} 
              />
            ))}
          </div>
          <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">
            Paso {step} de 4
          </p>
        </div>

        {/* 
          AnimatePresence: permite animar elementos cuando entran y salen del DOM.
          mode="wait": espera a que el elemento saliente termine antes de mostrar el entrante.
        */}
        <AnimatePresence mode="wait">
          {/* PASO 1: Nombre */}
          {step === 1 && (
            <motion.div 
              key="step1"
              initial={{ opacity: 0, x: 20 }}  // Empieza desplazado a la derecha
              animate={{ opacity: 1, x: 0 }}   // Llega a su posición normal
              exit={{ opacity: 0, x: -20 }}    // Sale hacia la izquierda
              className="space-y-6"
            >
              <div className="space-y-2">
                <h2 className="text-3xl font-bold tracking-tight">¡Bienvenido!</h2>
                <p className="text-zinc-500">Empecemos con lo básico para crear tu plan personalizado.</p>
              </div>
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-zinc-400">Tu nombre</label>
                  <input 
                    type="text" 
                    value={formData.name}
                    // onChange: se ejecuta cada vez que el usuario escribe
                    // e.target.value = el texto actual del input
                    // El spread (...formData) copia todos los campos existentes
                    // y solo sobreescribimos "name"
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Ej. Juan"
                    className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl focus:ring-2 focus:ring-zinc-900 outline-none transition-all"
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* PASO 2: Hábitos de consumo */}
          {step === 2 && (
            <motion.div 
              key="step2"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="space-y-2">
                <h2 className="text-3xl font-bold tracking-tight">Tus hábitos</h2>
                <p className="text-zinc-500">Cuéntanos sobre tu consumo actual.</p>
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase text-zinc-400">Cigarrillos/día</label>
                    <input 
                      type="number" 
                      value={formData.cigarettesPerDay}
                      // Number(): convierte el string del input a número
                      // En Python: int(e.target.value)
                      onChange={e => setFormData({ ...formData, cigarettesPerDay: Number(e.target.value) })}
                      min="1" max="100"
                      className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase text-zinc-400">Precio paquete ($)</label>
                    <input 
                      type="number" 
                      step="0.01"  // Permite decimales de 2 dígitos
                      value={formData.packPrice}
                      onChange={e => setFormData({ ...formData, packPrice: Number(e.target.value) })}
                      min="0.01"
                      className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-zinc-400">Cigarrillos por paquete</label>
                  <input 
                    type="number" 
                    value={formData.cigarettesPerPack}
                    onChange={e => setFormData({ ...formData, cigarettesPerPack: Number(e.target.value) })}
                    min="1" max="50"
                    className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none"
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* PASO 3: Horarios */}
          {step === 3 && (
            <motion.div 
              key="step3"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="space-y-2">
                <h2 className="text-3xl font-bold tracking-tight">Tus horarios</h2>
                <p className="text-zinc-500">Esto nos ayuda a calcular los intervalos de tiempo.</p>
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase text-zinc-400 flex items-center gap-1">
                      <Sun size={12} /> Despertar
                    </label>
                    <input 
                      type="time"  // Input de tipo hora, muestra selector de tiempo
                      value={formData.wakeTime}
                      onChange={e => setFormData({ ...formData, wakeTime: e.target.value })}
                      className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase text-zinc-400 flex items-center gap-1">
                      <Moon size={12} /> Dormir
                    </label>
                    <input 
                      type="time"
                      value={formData.sleepTime}
                      onChange={e => setFormData({ ...formData, sleepTime: e.target.value })}
                      className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none"
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* PASO 4: Meta de tiempo */}
          {step === 4 && (
            <motion.div 
              key="step4"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="space-y-2">
                <h2 className="text-3xl font-bold tracking-tight">Tu meta</h2>
                <p className="text-zinc-500">¿En cuánto tiempo quieres dejar de fumar por completo?</p>
              </div>
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-zinc-400">Meses para dejarlo</label>
                  {/* Select: menú desplegable */}
                  <select 
                    value={formData.monthsToQuit}
                    onChange={e => setFormData({ ...formData, monthsToQuit: Number(e.target.value) })}
                    className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none appearance-none cursor-pointer"
                  >
                    <option value={1}>1 mes (Intenso)</option>
                    <option value={3}>3 meses (Recomendado)</option>
                    <option value={6}>6 meses (Gradual)</option>
                    <option value={12}>12 meses (Largo plazo)</option>
                  </select>
                </div>
              </div>
              
              {/* Tarjeta de motivación */}
              <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
                <p className="text-emerald-800 text-sm font-medium">
                  ¡Estás a un paso de empezar una vida más saludable!
                </p>
                <p className="text-emerald-600 text-xs mt-1">
                  Tu meta: ir de {formData.cigarettesPerDay} cig/día a 0 en {formData.monthsToQuit} mes{formData.monthsToQuit > 1 ? 'es' : ''}.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Botones de navegación del formulario */}
        <div className="flex gap-3 pt-4">
          {/* Solo mostramos "Atrás" si no estamos en el paso 1 */}
          {step > 1 && (
            <button 
              onClick={back}
              className="flex-1 py-4 bg-zinc-100 text-zinc-900 rounded-2xl font-semibold hover:bg-zinc-200 transition-all"
            >
              Atrás
            </button>
          )}
          
          <button 
            // Si estamos en el último paso, llamamos onComplete con los datos
            // Si no, avanzamos al siguiente paso
            onClick={step === 4 ? () => onComplete(formData) : next}
            // disabled: deshabilita el botón si el nombre está vacío en el paso 1
            disabled={step === 1 && !formData.name.trim()}
            className="flex-[2] py-4 bg-zinc-900 text-white rounded-2xl font-semibold hover:bg-zinc-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {step === 4 ? 'EMPEZAR AHORA' : 'Siguiente'}
            <ChevronRight size={18} />
          </button>
        </div>
        
      </div>
    </div>
  );
}
