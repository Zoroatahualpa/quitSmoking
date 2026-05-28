/* ============================================================
   ARCHIVO: types.ts
   ¿QUÉ ES ESTO?
   
   TypeScript es JavaScript con "tipos". En Python, puedes hacer:
     nombre = "Juan"
     edad = 25
   ...y Python no te avisa si luego intentas hacer nombre + edad.
   
   TypeScript SÍ te avisa: te dice "oye, nombre es un string
   y edad es un número, no los puedes sumar así".
   
   En este archivo definimos "interfaces": son como plantillas
   o contratos que dicen exactamente qué campos tiene un objeto
   y de qué tipo es cada campo.
   
   Es similar a las dataclasses de Python:
     @dataclass
     class UserData:
         name: str
         cigarettes_per_day: int
   ============================================================ */

/* 
   INTERFACE UserData
   Define la estructura de los datos del usuario.
   El símbolo "?" después de un campo significa que es OPCIONAL
   (puede existir o no). Sin "?", es OBLIGATORIO.
*/
export interface UserData {
  name: string;                // Nombre del usuario (texto)
  cigarettesPerDay: number;    // Cuántos cigarrillos fuma actualmente
  packPrice: number;           // Precio del paquete (número decimal)
  cigarettesPerPack: number;   // Cuántos cigarrillos trae el paquete
  sleepTime: string;           // Hora de dormir en formato "HH:mm" ej: "23:00"
  wakeTime: string;            // Hora de despertar configurada ej: "07:00"
  monthsToQuit: number;        // Meta: en cuántos meses quiere dejar de fumar
}

/*
   INTERFACE CigaretteLog
   Cada vez que el usuario registra un cigarrillo, creamos
   un objeto de este tipo y lo guardamos en la lista de logs.
*/
export interface CigaretteLog {
  id: string;          // Identificador único, como un número de serie
  timestamp: number;   // Momento exacto en milisegundos (ej: 1709856000000)
                       // Es como time.time() en Python pero en milisegundos
  
  /*
     "status" solo puede ser UNO de estos tres valores exactos.
     Esto se llama "union type" en TypeScript.
     En Python sería como un Enum:
       class Status(Enum):
           CONTROLLED = 'controlled'
           EARLY = 'early'
           FIRST = 'first'
  */
  status: 'controlled' | 'early' | 'first';
  savings: number;     // Cuánto dinero se ahorró con este cigarrillo
}

/*
   INTERFACE AppState
   El estado COMPLETO de la aplicación.
   React guarda este objeto en memoria y cada vez que cambia,
   re-dibuja la pantalla automáticamente.
   
   El símbolo "| null" significa que el valor puede ser
   ese tipo O puede ser null (vacío/inexistente).
   En Python sería equivalente a Optional[UserData].
*/
export interface AppState {
  userData: UserData | null;          // Datos del usuario (null si no hizo onboarding)
  isAwake: boolean;                   // ¿Ya presionó "Desperté" hoy?
  wakeTimeReal: number | null;        // Timestamp real de cuando presionó "Desperté"
  firstCigaretteTime: number | null;  // Timestamp del primer cigarrillo del día
  nextCigaretteTime: number | null;   // Timestamp de cuándo puede fumar el siguiente
  logs: CigaretteLog[];               // Lista de todos los cigarrillos del día
                                       // En Python: List[CigaretteLog]
  currentDayCigarettes: number;       // Contador del día actual (puede diferir de logs.length)
  theme: 'light' | 'dark';           // Tema visual actual
  lastResetDate: string;              // NUEVO: fecha del último reseteo (ej: "2024-01-15")
                                      // Usamos esto para detectar cambio de día automáticamente
  dailyTarget: number;                // NUEVO: meta de cigarrillos para HOY (va bajando con el tiempo)
}
