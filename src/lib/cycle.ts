// ============================================================
// Ciclo de día (v1.2): de "Desperté" a "Me voy a dormir".
// Todo se DERIVA de: el perfil, los resúmenes de día, los registros del día más reciente y la hora.
// Lo único que se escribe en Firestore es el Desperté y el Me voy a dormir.
// ============================================================
import type { CigaretteLog, DaySummary, Profile } from '../types';
import {
  addDaysToKey, awakeMinFor, classifyCigarette, costPerCigaretteCents, dailyTargetFor, dayKeyDate,
  daySavings, effectiveBase, estimateSleepMin, inAdjustmentWindow, inferenceThresholdMin,
  intervalMinFor, localDateKey, nextCigaretteAt, notificationAt, planDayIndex,
  planProgressPercent, totalPlanDays, uniqueDayKey,
} from './plan';
import type { Classification, DaySavings } from './plan';

const MS_PER_MIN = 60_000;

export type ClosedBy = 'button' | 'inferred';

/** Hora del último registro del día, o la del Desperté si todavía no hay ninguno. */
export function lastActivityAt(day: DaySummary, logs: readonly CigaretteLog[]): number {
  return logs.length > 0 ? logs[logs.length - 1].timestamp : day.wakeUpAt;
}

/**
 * ¿Terminó el día más reciente? Por botón (sleepAt) o inferido: ya se cruzó una medianoche
 * y pasaron max(4 h, espera + 1 h) sin actividad. El sueño inferido empieza en el último registro.
 */
export function latestDayClosure(
  day: DaySummary,
  logs: readonly CigaretteLog[],
  now: number,
): { closedBy: ClosedBy | null; sleepStartAt: number | null } {
  if (day.sleepAt !== null) return { closedBy: 'button', sleepStartAt: day.sleepAt };
  const last = lastActivityAt(day, logs);
  const crossedMidnight = localDateKey(now) > dayKeyDate(day.dayKey);
  const idle = now - last >= inferenceThresholdMin(day.intervalMin) * MS_PER_MIN;
  if (crossedMidnight && idle) return { closedBy: 'inferred', sleepStartAt: last };
  return { closedBy: null, sleepStartAt: null };
}

export interface NextDayPreview {
  /** Fecha prevista del próximo Desperté. */
  dateKey: string;
  baseline: number;
  target: number;
  awakeMin: number;
  intervalMin: number;
  planDay: number;
}

/** La fecha del próximo día: la de hoy, o la siguiente a la del último día si ese terminó hoy. */
function previewDateKey(days: readonly DaySummary[], now: number): string {
  const today = localDateKey(now);
  if (days.length === 0) return today;
  const afterLast = addDaysToKey(dayKeyDate(days[days.length - 1].dayKey), 1);
  return afterLast > today ? afterLast : today;
}

/** Cómo sería el día que empieza ahora (o mañana): base, tope, horas despierto y espera. */
export function previewNextDay(profile: Profile, days: readonly DaySummary[], now: number): NextDayPreview {
  const dateKey = previewDateKey(days, now);
  const baseline = effectiveBase(profile.cigarettesPerDay, days);
  const target = dailyTargetFor(
    { cigarettesPerDay: baseline, monthsToQuit: profile.monthsToQuit },
    profile.planStartDate,
    dateKey,
  );
  const awakeMin = awakeMinFor(estimateSleepMin(profile, days));
  return {
    dateKey,
    baseline,
    target,
    awakeMin,
    intervalMin: intervalMinFor(awakeMin, target),
    planDay: planDayIndex(profile.planStartDate, dateKey) + 1,
  };
}

/** El resumen de día nuevo que se guarda al pulsar "Desperté", con todo lo que queda congelado. */
export function buildNewDay(profile: Profile, days: readonly DaySummary[], wakeUpAt: number): DaySummary {
  const dayKey = uniqueDayKey(wakeUpAt, days.map(d => d.dayKey));
  const baseline = effectiveBase(profile.cigarettesPerDay, days);
  const target = dailyTargetFor(
    { cigarettesPerDay: baseline, monthsToQuit: profile.monthsToQuit },
    profile.planStartDate,
    dayKey,
  );
  const awakeMin = awakeMinFor(estimateSleepMin(profile, days));
  return {
    dayKey,
    wakeUpAt,
    sleepAt: null,
    smoked: 0,
    earlyCount: 0,
    overCount: 0,
    calibratingCount: 0,
    baseline,
    target,
    costPerCigCents: costPerCigaretteCents(profile),
    awakeMin,
    intervalMin: intervalMinFor(awakeMin, target),
    confirmedBase: null,
    baseDeclined: false,
  };
}

/** El mismo día, con un cigarrillo más contado (para guardar el primero junto con el Desperté). */
export function countLog(day: DaySummary, log: Pick<CigaretteLog, 'status' | 'calibrating'>): DaySummary {
  return {
    ...day,
    smoked: day.smoked + 1,
    earlyCount: day.earlyCount + (log.status === 'early' ? 1 : 0),
    overCount: day.overCount + (log.status === 'over' && !log.calibrating ? 1 : 0),
    calibratingCount: day.calibratingCount + (log.status === 'over' && log.calibrating ? 1 : 0),
  };
}

export interface CigarettePlan extends Classification {
  smokedBefore: number;
  nextAt: number | null;
}

/** Qué pasaría si la persona registra un cigarrillo ahora en este día. */
export function planCigarette(p: {
  day: DaySummary;
  ordinal: number;
  logs: readonly CigaretteLog[];
  now: number;
}): CigarettePlan {
  const smokedBefore = p.logs.length;
  const last = smokedBefore > 0 ? p.logs[smokedBefore - 1] : null;
  const nextAt = nextCigaretteAt({
    lastLogAt: last ? last.timestamp : null,
    smoked: smokedBefore,
    target: p.day.target,
    intervalMin: p.day.intervalMin,
  });
  const c = classifyCigarette({
    smokedBefore,
    target: p.day.target,
    baseline: p.day.baseline,
    inAdjustment: inAdjustmentWindow(p.ordinal),
    now: p.now,
    nextAt,
  });
  return { ...c, smokedBefore, nextAt };
}

export interface PendingBase {
  dayKey: string;
  smoked: number;
  /** La base vigente hoy. */
  baseline: number;
}

/**
 * Pregunta pendiente "¿tomamos X como tu punto de partida?": un día cerrado de la ventana inicial
 * en el que fumó más que la base vigente y aún no respondió. Se pregunta por el más reciente.
 */
export function pendingBaseQuestion(
  declaredBase: number,
  days: readonly DaySummary[],
  latestClosed: boolean,
  latestSmoked: number,
): PendingBase | null {
  const current = effectiveBase(declaredBase, days);
  for (let i = Math.min(days.length, 7) - 1; i >= 0; i--) {
    const d = days[i];
    const isLatest = i === days.length - 1;
    if (isLatest && !latestClosed) continue;
    const smoked = isLatest ? latestSmoked : d.smoked;
    if (smoked > current && d.confirmedBase === null && !d.baseDeclined) {
      return { dayKey: d.dayKey, smoked, baseline: current };
    }
  }
  return null;
}

// ── Vista completa del ciclo ─────────────────────────────────

export interface LatestDayView {
  day: DaySummary;
  /** 1 = el primer día con Desperté. */
  ordinal: number;
  inAdjustment: boolean;
  closedBy: ClosedBy | null;
  sleepStartAt: number | null;
  smoked: number;
  remaining: number;
  nextAt: number | null;
  /** Desperté + horas despierto previstas. Hasta ahí se programan avisos. */
  expectedSleepAt: number;
  /** Hora en la que debe sonar el aviso (null = no hay aviso). */
  notifyAt: number | null;
  savings: DaySavings;
  /** Cigarrillos que cuentan como fallo: adelantados + por encima del tope. */
  failures: number;
}

export interface CycleView {
  /** awake = hay un día abierto; sleeping = día cerrado o todavía no hay ninguno. */
  phase: 'awake' | 'sleeping';
  latest: LatestDayView | null;
  /** Ahorro total contra el hábito de los días cerrados, en centavos. */
  totalSavedCents: number;
  pendingBase: PendingBase | null;
  preview: NextDayPreview;
  /** Día del plan que se muestra: el del día abierto o el del próximo. */
  planDay: number;
  totalDays: number;
  progress: number;
}

/**
 * `days` ordenados del más antiguo al más reciente.
 * `logs` son los registros del día más reciente, ordenados por hora.
 */
export function deriveCycle(
  profile: Profile,
  days: readonly DaySummary[],
  logs: readonly CigaretteLog[],
  now: number,
): CycleView {
  const preview = previewNextDay(profile, days, now);
  const lastDay = days.length > 0 ? days[days.length - 1] : null;

  let latest: LatestDayView | null = null;
  let totalSavedCents = 0;
  for (let i = 0; i < days.length - 1; i++) {
    totalSavedCents += daySavings(days[i], days[i].smoked).vsHabitCents;
  }

  if (lastDay) {
    const { closedBy, sleepStartAt } = latestDayClosure(lastDay, logs, now);
    const smoked = logs.length;
    const nextAt = closedBy
      ? null
      : nextCigaretteAt({
          lastLogAt: smoked > 0 ? logs[smoked - 1].timestamp : null,
          smoked,
          target: lastDay.target,
          intervalMin: lastDay.intervalMin,
        });
    const expectedSleepAt = lastDay.wakeUpAt + lastDay.awakeMin * MS_PER_MIN;
    const savings = daySavings(lastDay, smoked);
    if (closedBy) totalSavedCents += savings.vsHabitCents;

    latest = {
      day: lastDay,
      ordinal: days.length,
      inAdjustment: inAdjustmentWindow(days.length),
      closedBy,
      sleepStartAt,
      smoked,
      remaining: Math.max(0, lastDay.target - smoked),
      nextAt,
      expectedSleepAt,
      notifyAt: notificationAt({ nextAt, expectedSleepAt, now }),
      savings,
      failures: lastDay.earlyCount + lastDay.overCount,
    };
  }

  const awake = latest !== null && latest.closedBy === null;
  const planDay = awake ? planDayIndex(profile.planStartDate, latest!.day.dayKey) + 1 : preview.planDay;

  return {
    phase: awake ? 'awake' : 'sleeping',
    latest,
    totalSavedCents,
    pendingBase: pendingBaseQuestion(
      profile.cigarettesPerDay,
      days,
      latest !== null && latest.closedBy !== null,
      latest ? latest.smoked : 0,
    ),
    preview,
    planDay,
    totalDays: totalPlanDays(profile.monthsToQuit),
    progress: planProgressPercent(
      profile.planStartDate,
      awake ? latest!.day.dayKey : preview.dateKey,
      profile.monthsToQuit,
    ),
  };
}
