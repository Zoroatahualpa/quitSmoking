// ============================================================
// Lógica del plan: fechas LOCALES, meta diaria, intervalos y ahorro.
// Son funciones puras (sin React ni Firebase) para poder probarlas.
// ============================================================
import type { LogStatus, UserData } from '../types';

export const LIMITS = {
  nameMax: 30,
  cigarettesPerDay: { min: 1, max: 100 },
  packPrice: { min: 0.01, max: 1000 },
  cigarettesPerPack: { min: 1, max: 100 },
  /** Mínimo de horas entre "Dormir" y "Despertar". */
  minSleepMinutes: 60,
  /** Mínimo de horas despierto al día. */
  minActiveMinutes: 120,
} as const;

/** Evita temporizadores de segundos si la meta es muy alta. */
export const MIN_INTERVAL_MIN = 5;

const MS_PER_MIN = 60_000;
const MS_PER_DAY = 86_400_000;
const DAY_MIN = 1440;

// ── Horarios ─────────────────────────────────────────────────

/** "HH:MM" → minutos desde medianoche. NaN si el formato no es válido. */
export function parseHHMM(value: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(value ?? '');
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return NaN;
  return h * 60 + min;
}

export interface Schedule {
  wakeMin: number;
  sleepMin: number;
  /** Minutos dormido (de "Dormir" a "Despertar"). */
  sleepWindowMin: number;
  /** Minutos despierto (de "Despertar" a "Dormir"). */
  activeMin: number;
  /**
   * Hora (en minutos desde medianoche) en que cambia el día del plan.
   * Normalmente es la medianoche (0). Si te duermes DESPUÉS de medianoche
   * (p. ej. 02:00–10:00), a esa hora sigues despierto, así que el día
   * cambia a la mitad de tu sueño y tu día no se parte en dos.
   */
  rolloverMin: number;
}

export function scheduleOf(u: Pick<UserData, 'wakeTime' | 'sleepTime'>): Schedule {
  let wake = parseHHMM(u.wakeTime);
  let sleep = parseHHMM(u.sleepTime);
  if (Number.isNaN(wake)) wake = 7 * 60;
  if (Number.isNaN(sleep)) sleep = 23 * 60;
  // Horarios iguales no tienen sentido: asumimos 8 horas de sueño.
  if (sleep === wake) sleep = (wake - 8 * 60 + DAY_MIN) % DAY_MIN;

  const sleepWindowMin = (wake - sleep + DAY_MIN) % DAY_MIN;
  return {
    wakeMin: wake,
    sleepMin: sleep,
    sleepWindowMin,
    activeMin: DAY_MIN - sleepWindowMin,
    rolloverMin: rolloverFor(sleep, sleepWindowMin),
  };
}

/** Medianoche si cae dentro de tu sueño; si no, la mitad de tu sueño. */
function rolloverFor(sleepMin: number, sleepWindowMin: number): number {
  const minutesFromSleepToMidnight = (DAY_MIN - sleepMin) % DAY_MIN;
  return minutesFromSleepToMidnight < sleepWindowMin
    ? 0
    : (sleepMin + Math.floor(sleepWindowMin / 2)) % DAY_MIN;
}

/** Mensaje de error si los horarios no sirven para armar el plan; null si están bien. */
export function scheduleError(wakeTime: string, sleepTime: string): string | null {
  const wake = parseHHMM(wakeTime);
  const sleep = parseHHMM(sleepTime);
  if (Number.isNaN(wake) || Number.isNaN(sleep)) {
    return 'Elige una hora válida para despertar y para dormir.';
  }
  const asleep = (wake - sleep + DAY_MIN) % DAY_MIN;
  if (asleep < LIMITS.minSleepMinutes) {
    return 'Entre "Dormir" y "Despertar" debe haber al menos 1 hora.';
  }
  if (DAY_MIN - asleep < LIMITS.minActiveMinutes) {
    return 'Debes pasar al menos 2 horas despierto al día.';
  }
  return null;
}

// ── Días (siempre en hora local del teléfono) ────────────────

const pad = (n: number) => String(n).padStart(2, '0');

/** Date → "YYYY-MM-DD" con el calendario LOCAL (no UTC). */
export function formatDayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDayKey(key: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
}

/** Días de calendario entre dos claves. No depende de horario de verano. */
export function daysBetween(fromKey: string, toKey: string): number {
  const a = parseDayKey(fromKey);
  const b = parseDayKey(toKey);
  if (!a || !b) return 0;
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / MS_PER_DAY);
}

/** Día del plan al que pertenece un instante (usa la hora de pared local). */
export function dayKeyAt(ms: number, rolloverMin: number): string {
  const d = new Date(ms);
  if (d.getHours() * 60 + d.getMinutes() < rolloverMin) d.setDate(d.getDate() - 1);
  return formatDayKey(d);
}

/** Instante local de las `minutes` (desde medianoche) del día `dayKey` (+ días). */
export function localTimestamp(dayKey: string, minutes: number, plusDays = 0): number {
  const p = parseDayKey(dayKey);
  if (!p) return NaN;
  return new Date(p.y, p.m - 1, p.d + plusDays, Math.floor(minutes / 60), minutes % 60).getTime();
}

/** Hora nominal de despertar y de dormir para un día del plan. */
export function dayWindow(dayKey: string, s: Schedule): { wakeAt: number; sleepAt: number } {
  return {
    wakeAt: localTimestamp(dayKey, s.wakeMin),
    // Si la hora de dormir es "menor" que la de despertar, ocurre ya de madrugada.
    sleepAt: localTimestamp(dayKey, s.sleepMin, s.sleepMin > s.wakeMin ? 0 : 1),
  };
}

// ── Meta diaria ──────────────────────────────────────────────

export function totalPlanDays(monthsToQuit: number): number {
  return Math.max(1, Math.round(monthsToQuit * 30));
}

/** Día del plan, empezando en 0. */
export function planDayIndex(planStartDate: string, dayKey: string): number {
  return Math.max(0, daysBetween(planStartDate, dayKey));
}

/**
 * Baja linealmente desde el consumo habitual hasta 0 al terminar el plazo.
 * Se redondea hacia arriba: la meta nunca baja más rápido que la recta.
 */
export function dailyTargetFor(
  u: Pick<UserData, 'cigarettesPerDay' | 'monthsToQuit'>,
  planStartDate: string,
  dayKey: string,
): number {
  const total = totalPlanDays(u.monthsToQuit);
  const elapsed = planDayIndex(planStartDate, dayKey);
  if (elapsed >= total) return 0;
  return Math.ceil((u.cigarettesPerDay * (total - elapsed)) / total);
}

export function planProgressPercent(planStartDate: string, dayKey: string, monthsToQuit: number): number {
  const total = totalPlanDays(monthsToQuit);
  return Math.min(100, Math.round((planDayIndex(planStartDate, dayKey) / total) * 100));
}

// ── Espera entre cigarrillos ─────────────────────────────────

/**
 * Hora (ms) a partir de la cual toca el siguiente cigarrillo permitido.
 * Reparte lo que queda de la meta en el tiempo que queda hasta dormir:
 *   intervalo = minutos hasta dormir ÷ (cigarrillos restantes + 1)
 * Si vas "a tiempo" da lo mismo que dividir el día en partes iguales;
 * si te adelantas o empiezas tarde, se reajusta solo.
 * Devuelve null si ya no quedan cigarrillos de la meta de hoy.
 */
export function nextAllowedAt(p: {
  lastLogAt: number;
  smokedToday: number;
  target: number;
  sleepAt: number;
  activeMin: number;
}): number | null {
  const remaining = p.target - p.smokedToday;
  if (remaining <= 0) return null;

  const minutesToSleep = (p.sleepAt - p.lastLogAt) / MS_PER_MIN;
  const interval =
    minutesToSleep > 0 ? minutesToSleep / (remaining + 1) : p.activeMin / p.target;

  return p.lastLogAt + Math.max(MIN_INTERVAL_MIN, interval) * MS_PER_MIN;
}

export function classifyCigarette(p: {
  smokedBefore: number;
  target: number;
  now: number;
  nextAllowed: number | null;
}): LogStatus {
  if (p.smokedBefore >= p.target) return 'over';
  if (p.smokedBefore === 0) return 'first';
  return p.nextAllowed !== null && p.now < p.nextAllowed ? 'early' : 'controlled';
}

// ── Dinero ───────────────────────────────────────────────────

export function costPerCigarette(u: Pick<UserData, 'packPrice' | 'cigarettesPerPack'>): number {
  return u.cigarettesPerPack > 0 ? u.packPrice / u.cigarettesPerPack : 0;
}

/**
 * Ahorro de un cigarrillo: cuántos cigarrillos habrías fumado con tu ritmo
 * de antes durante el tiempo que aguantaste (menos el que acabas de fumar).
 * `gapMin` = minutos desde el cigarrillo anterior (o desde que despertaste).
 */
export function savingsForGap(u: UserData, gapMin: number): number {
  if (u.cigarettesPerDay <= 0 || gapMin <= 0) return 0;
  const habitIntervalMin = scheduleOf(u).activeMin / u.cigarettesPerDay;
  const avoided = Math.max(0, gapMin / habitIntervalMin - 1);
  return Math.round(avoided * costPerCigarette(u) * 10_000) / 10_000;
}
