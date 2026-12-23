// ============================================================
// Reglas del plan (v1.2): meta diaria, horas despierto, espera fija y ahorro real.
// Son funciones puras (sin React ni Firebase) para poder probarlas.
// ============================================================
import type { DaySummary, LogStatus, UserData } from '../types';

export const LIMITS = {
  nameMax: 30,
  cigarettesPerDay: { min: 1, max: 100 },
  packPrice: { min: 0.01, max: 1000 },
  cigarettesPerPack: { min: 1, max: 100 },
  /** Mínimo entre "Dormir" y "Despertar". */
  minSleepMinutes: 60,
  /** Mínimo despierto al día. */
  minActiveMinutes: 120,
} as const;

/** Salvaguarda interna: la espera nunca baja de 5 minutos. */
export const MIN_INTERVAL_MIN = 5;
/** Días con "Desperté" durante los que el plan se ajusta al consumo real. */
export const AJUSTE_DIAS = 7;
/** Rango admitido para las horas de sueño (descarta datos raros). */
export const SLEEP_RANGE_MIN = { min: 180, max: 720 } as const;
export const NIGHTS_WINDOW = 7;
export const MIN_NIGHTS = 3;
/** Sueño inferido: horas mínimas sin actividad (además de ya haber cruzado la medianoche). */
export const INFERENCE_MIN_INACTIVITY_MIN = 240;
/** Mínimo entre mensajes del Coach por cigarrillos de más. */
export const COACH_MIN_GAP_MS = 15 * 60_000;
export const PAUSE_SECONDS = 60;

const MS_PER_MIN = 60_000;
const MS_PER_DAY = 86_400_000;
const DAY_MIN = 1440;

// ── Horarios del onboarding ──────────────────────────────────

/** "HH:MM" → minutos desde medianoche. NaN si el formato no es válido. */
export function parseHHMM(value: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(value ?? '');
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return NaN;
  return h * 60 + min;
}

/** Minutos que la persona dice dormir (de "Dormir" a "Despertar"). */
export function profileSleepMin(u: Pick<UserData, 'wakeTime' | 'sleepTime'>): number {
  let wake = parseHHMM(u.wakeTime);
  let sleep = parseHHMM(u.sleepTime);
  if (Number.isNaN(wake)) wake = 7 * 60;
  if (Number.isNaN(sleep)) sleep = 23 * 60;
  const asleep = (wake - sleep + DAY_MIN) % DAY_MIN;
  return asleep === 0 ? 8 * 60 : asleep;
}

/** Mensaje de error si los horarios no sirven; null si están bien. */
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

// ── Claves de día (siempre en hora local del teléfono) ───────

const pad = (n: number) => String(n).padStart(2, '0');

/** Date → "YYYY-MM-DD" con el calendario LOCAL (no UTC). */
export function formatDayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Fecha local de un instante, como "YYYY-MM-DD". */
export function localDateKey(ms: number): string {
  return formatDayKey(new Date(ms));
}

/** Acepta "2026-12-07" y "2026-12-07-2" (día repetido). */
export function parseDayKey(key: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:-\d+)?$/.exec(key);
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
}

/** La parte de fecha de una clave de día: "2026-12-07-2" → "2026-12-07". */
export function dayKeyDate(key: string): string {
  const p = parseDayKey(key);
  return p ? `${p.y}-${pad(p.m)}-${pad(p.d)}` : key;
}

/** Días de calendario entre dos claves. No depende de horario de verano. */
export function daysBetween(fromKey: string, toKey: string): number {
  const a = parseDayKey(fromKey);
  const b = parseDayKey(toKey);
  if (!a || !b) return 0;
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / MS_PER_DAY);
}

export function addDaysToKey(dateKey: string, n: number): string {
  const p = parseDayKey(dateKey);
  if (!p) return dateKey;
  const d = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/**
 * Clave del día que empieza con este "Desperté": la fecha local del despertar.
 * Si ya hay un día con esa fecha (despertó dos veces el mismo día), usa -2, -3…
 */
export function uniqueDayKey(wakeUpAt: number, existing: Iterable<string>): string {
  const taken = new Set(existing);
  const base = localDateKey(wakeUpAt);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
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
 * Tope de cigarrillos de un día: baja en línea recta desde la base hasta 0 al cumplirse el plazo.
 * Se redondea hacia arriba: nunca baja más rápido que la recta. Es un tope, no una cuota.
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

// ── Editar el plan: plazo y día del plan ─────────────────────

/** Plazos que se pueden elegir al editar el plan, en meses. */
export const PLAN_TERMS_MONTHS = [1, 2, 3, 4, 6, 9, 12] as const;

/**
 * Fecha de inicio del plan para que `refDayKey` (el día que se está viviendo o el próximo) sea el día `planDay`
 * (1 = el primer día). Retroceder el día del plan = mover el inicio a una fecha más reciente.
 */
export function planStartForDay(refDayKey: string, planDay: number): string {
  return addDaysToKey(dayKeyDate(refDayKey), -(Math.max(1, Math.round(planDay)) - 1));
}

/**
 * El primer día del plan (1 = el primero) en el que el tope baja a `target` o menos. Sirve para
 * cambiar el plazo sin que el tope de hoy suba: "mantener mi tope de hoy".
 * Si el tope es 0 devuelve el último día del plan.
 */
export function planDayForTarget(base: number, monthsToQuit: number, target: number): number {
  const total = totalPlanDays(monthsToQuit);
  for (let elapsed = 0; elapsed < total; elapsed++) {
    // ceil(base × (total − elapsed) ÷ total) ≤ target  ⇔  base × (total − elapsed) ≤ target × total
    if (base * (total - elapsed) <= target * total) return elapsed + 1;
  }
  return total;
}

export interface PlanPreview {
  planStartDate: string;
  totalDays: number;
  /** Tope del día de referencia con estos valores. */
  target: number;
  /** Espera entre cigarrillos de ese día. */
  intervalMin: number;
  /** Primer día con tope 0 (YYYY-MM-DD). */
  quitDateKey: string;
}

/** Cómo quedaría el plan con un plazo y un día del plan, antes de guardarlo. */
export function previewPlan(p: {
  baseline: number;
  monthsToQuit: number;
  planDay: number;
  refDayKey: string;
  awakeMin: number;
}): PlanPreview {
  const planStartDate = planStartForDay(p.refDayKey, p.planDay);
  const target = dailyTargetFor(
    { cigarettesPerDay: p.baseline, monthsToQuit: p.monthsToQuit },
    planStartDate,
    dayKeyDate(p.refDayKey),
  );
  const totalDays = totalPlanDays(p.monthsToQuit);
  return {
    planStartDate,
    totalDays,
    target,
    intervalMin: intervalMinFor(p.awakeMin, target),
    quitDateKey: addDaysToKey(planStartDate, totalDays),
  };
}

// ── Horas despierto y espera fija ────────────────────────────

/**
 * Noches reales (en minutos) de las últimas NIGHTS_WINDOW: desde el "Me voy a dormir" de un día
 * hasta el "Desperté" del siguiente. Solo cuentan las noches cerradas con el botón y dentro del rango.
 * `days` debe venir ordenado de más antiguo a más reciente.
 */
export function nightsFromDays(days: ReadonlyArray<Pick<DaySummary, 'wakeUpAt' | 'sleepAt'>>): number[] {
  const nights: number[] = [];
  for (let i = 1; i < days.length; i++) {
    const sleepAt = days[i - 1].sleepAt;
    nights.push(sleepAt === null ? NaN : (days[i].wakeUpAt - sleepAt) / MS_PER_MIN);
  }
  return nights
    .slice(-NIGHTS_WINDOW)
    .filter(n => Number.isFinite(n) && n >= SLEEP_RANGE_MIN.min && n <= SLEEP_RANGE_MIN.max);
}

/** Sueño estimado: promedio de las noches reales (mínimo 3); si no hay, el del perfil. */
export function estimateSleepMin(
  u: Pick<UserData, 'wakeTime' | 'sleepTime'>,
  days: ReadonlyArray<Pick<DaySummary, 'wakeUpAt' | 'sleepAt'>>,
): number {
  const nights = nightsFromDays(days);
  const raw =
    nights.length >= MIN_NIGHTS
      ? nights.reduce((sum, n) => sum + n, 0) / nights.length
      : profileSleepMin(u);
  return Math.round(Math.min(SLEEP_RANGE_MIN.max, Math.max(SLEEP_RANGE_MIN.min, raw)));
}

/** Horas despierto (en minutos) = 24 h − sueño. */
export const awakeMinFor = (sleepMin: number): number => DAY_MIN - sleepMin;

/** Espera fija entre cigarrillos: ceil(horas despierto ÷ tope), nunca menos de 5 min. 0 si el tope es 0. */
export function intervalMinFor(awakeMin: number, target: number): number {
  if (target <= 0) return 0;
  return Math.max(MIN_INTERVAL_MIN, Math.ceil(awakeMin / target));
}

/**
 * Hora del próximo cigarrillo previsto: el último REAL + la espera. No hay "recuperación" del
 * tiempo esperado de más. null si no hay cuenta (sin cigarrillos aún) o ya no queda tope.
 */
export function nextCigaretteAt(p: {
  lastLogAt: number | null;
  smoked: number;
  target: number;
  intervalMin: number;
}): number | null {
  if (p.lastLogAt === null || p.target <= 0 || p.smoked >= p.target || p.intervalMin <= 0) return null;
  return p.lastLogAt + p.intervalMin * MS_PER_MIN;
}

/** Hora (ms) del aviso, o null si no debe haber aviso (sin cupo, ya pasó o cae después de dormir). */
export function notificationAt(p: { nextAt: number | null; expectedSleepAt: number; now: number }): number | null {
  if (p.nextAt === null) return null;
  if (p.nextAt <= p.now + 1500) return null;
  if (p.nextAt >= p.expectedSleepAt) return null;
  return p.nextAt;
}

export interface Classification {
  status: LogStatus;
  /** Superó su base declarada durante el ajuste inicial: no es un fallo. */
  calibrating: boolean;
  /** Corresponde la pausa de 60 s con el Coach antes de registrar. */
  needsPause: boolean;
}

export function classifyCigarette(p: {
  smokedBefore: number;
  target: number;
  baseline: number;
  inAdjustment: boolean;
  now: number;
  nextAt: number | null;
}): Classification {
  if (p.smokedBefore >= p.target) {
    const calibrating = p.inAdjustment && p.smokedBefore >= p.baseline;
    return { status: 'over', calibrating, needsPause: !calibrating };
  }
  if (p.smokedBefore === 0) return { status: 'first', calibrating: false, needsPause: false };
  const early = p.nextAt !== null && p.now < p.nextAt;
  return { status: early ? 'early' : 'controlled', calibrating: false, needsPause: false };
}

// ── Sueño inferido ───────────────────────────────────────────

/** Horas sin actividad (en minutos) para dar por dormida a la persona: max(4 h, espera + 1 h). */
export const inferenceThresholdMin = (intervalMin: number): number =>
  Math.max(INFERENCE_MIN_INACTIVITY_MIN, intervalMin + 60);

// ── Dinero (en centavos de USD) ──────────────────────────────

/** Costo de un cigarrillo en centavos (puede tener decimales: $5,50 / 20 = 27,5). */
export function costPerCigaretteCents(u: Pick<UserData, 'packPrice' | 'cigarettesPerPack'>): number {
  if (u.cigarettesPerPack <= 0) return 0;
  return Math.round((u.packPrice / u.cigarettesPerPack) * 10_000) / 100;
}

/** Siempre un número entero de centavos. */
export const savingsCents = (cigarettes: number, costPerCigCents: number): number =>
  Math.round(Math.max(0, cigarettes) * costPerCigCents);

export interface DaySavings {
  /** Contra la meta: lo que no gastó respecto a lo que tenía permitido. */
  vsTargetCents: number;
  /** Contra el hábito: dinero real que dejó de gastar. Es el que suma al total. */
  vsHabitCents: number;
}

export function daySavings(
  d: Pick<DaySummary, 'baseline' | 'target' | 'costPerCigCents'>,
  smoked: number,
): DaySavings {
  return {
    vsTargetCents: savingsCents(d.target - smoked, d.costPerCigCents),
    vsHabitCents: savingsCents(d.baseline - smoked, d.costPerCigCents),
  };
}

// ── Hábito real: ajuste del punto de partida ─────────────────

/** Base vigente: la declarada o la mayor que la persona confirmó en sus primeros días. Solo sube. */
export function effectiveBase(
  declared: number,
  previousDays: ReadonlyArray<Pick<DaySummary, 'confirmedBase'>>,
): number {
  let base = declared;
  previousDays.forEach((d, i) => {
    if (i < AJUSTE_DIAS && d.confirmedBase !== null) base = Math.max(base, d.confirmedBase);
  });
  return base;
}

/** ¿El día número `ordinal` (1 = el primero con Desperté) está dentro de la ventana de ajuste? */
export const inAdjustmentWindow = (ordinal: number): boolean => ordinal <= AJUSTE_DIAS;
