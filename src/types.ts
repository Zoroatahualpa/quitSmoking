// Tipos compartidos por toda la app.

export type Theme = 'light' | 'dark';

/** Lo que la persona escribe en el onboarding. */
export interface UserData {
  name: string;
  /** Cigarrillos que fumaba al día antes de empezar el plan (la "base" declarada). */
  cigarettesPerDay: number;
  packPrice: number;
  cigarettesPerPack: number;
  /** "HH:MM". Solo sirven para estimar cuántas horas duerme (hasta que haya noches reales). */
  sleepTime: string;
  /** "HH:MM". */
  wakeTime: string;
  /** Plazo para llegar a 0 cigarrillos al día. */
  monthsToQuit: number;
}

/** Documento users/{uid} en Firestore. */
export interface Profile extends UserData {
  /** Fecha (YYYY-MM-DD, hora local) en que se creó el plan. */
  planStartDate: string;
}

/**
 * first      = primer cigarrillo del día
 * controlled = esperó el tiempo completo
 * early      = fumó antes de que terminara la espera (cuenta como fallo, pero reinicia la espera)
 * over       = fumó con el tope del día ya agotado
 */
export type LogStatus = 'first' | 'controlled' | 'early' | 'over';

/** Documento users/{uid}/logs/{id}. */
export interface CigaretteLog {
  id: string;
  /** Milisegundos desde 1970. */
  timestamp: number;
  /** Clave del día (users/{uid}/days/{dayKey}) al que pertenece. */
  dayKey: string;
  status: LogStatus;
  /** true = superó su base declarada durante la ventana de ajuste inicial: no es un fallo. */
  calibrating: boolean;
}

/**
 * Documento users/{uid}/days/{dayKey}: un día va de "Desperté" a "Me voy a dormir".
 * Guarda una instantánea (baseline, target, costo, horas despierto, intervalo) para que
 * editar el plan después no reescriba la historia.
 */
export interface DaySummary {
  /** Fecha local del "Desperté" (YYYY-MM-DD), con sufijo -2, -3… si ya había otro día así. */
  dayKey: string;
  wakeUpAt: number;
  /** Solo si la persona pulsó "Me voy a dormir" (el cierre inferido no se guarda). */
  sleepAt: number | null;
  smoked: number;
  earlyCount: number;
  /** Cigarrillos por encima del tope que SÍ cuentan como fallo. */
  overCount: number;
  /** Cigarrillos por encima de la base durante el ajuste inicial (no cuentan como fallo). */
  calibratingCount: number;
  /** Consumo habitual vigente ese día. */
  baseline: number;
  /** Tope de cigarrillos de ese día. */
  target: number;
  /** Costo de un cigarrillo, en centavos de USD (puede tener decimales). */
  costPerCigCents: number;
  /** Minutos despierto previstos para ese día (24 h menos el sueño estimado). */
  awakeMin: number;
  /** Espera fija entre cigarrillos de ese día (0 si el tope es 0). */
  intervalMin: number;
  /** Si la persona aceptó tomar este día como nuevo punto de partida. */
  confirmedBase: number | null;
  /** Si respondió "No, fue un día fuera de lo normal". */
  baseDeclined: boolean;
}
