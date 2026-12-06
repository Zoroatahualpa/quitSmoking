// Tipos compartidos por toda la app.

export type Theme = 'light' | 'dark';

/** Lo que la persona escribe en el onboarding. */
export interface UserData {
  name: string;
  /** Cigarrillos que fumaba al día antes de empezar el plan. */
  cigarettesPerDay: number;
  packPrice: number;
  cigarettesPerPack: number;
  /** "HH:MM" en hora local. */
  sleepTime: string;
  /** "HH:MM" en hora local. */
  wakeTime: string;
  /** Plazo para llegar a 0 cigarrillos al día. */
  monthsToQuit: number;
}

/** Momento en que la persona marcó "Desperté" en un día del plan. */
export interface WakeUp {
  dayKey: string;
  /** Milisegundos desde 1970. */
  at: number;
}

/** Documento users/{uid} en Firestore. */
export interface Profile extends UserData {
  /** Día del plan en que empezó (YYYY-MM-DD, hora local). */
  planStartDate: string;
  /** Ahorro acumulado, se actualiza junto con cada registro. */
  totalSavings: number;
  wakeUp: WakeUp | null;
}

/**
 * first      = primer cigarrillo del día
 * controlled = esperó el tiempo completo
 * early      = fumó antes de que terminara la espera
 * over       = fumó con la meta del día ya agotada
 */
export type LogStatus = 'first' | 'controlled' | 'early' | 'over';

/** Documento users/{uid}/logs/{id}. */
export interface CigaretteLog {
  id: string;
  /** Milisegundos desde 1970. */
  timestamp: number;
  /** Día del plan al que pertenece (YYYY-MM-DD, hora local). */
  dayKey: string;
  status: LogStatus;
  savings: number;
}
