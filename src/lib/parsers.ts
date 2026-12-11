// Convierte lo que llega de Firestore (tipos sueltos) en objetos con forma segura.
// Si falta algo esencial devuelve null en vez de romper la pantalla.
import type { CigaretteLog, DaySummary, LogStatus, Profile } from '../types';

const STATUSES: readonly LogStatus[] = ['first', 'controlled', 'early', 'over'];

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

export function parseProfile(data: unknown): Profile | null {
  if (!isRecord(data)) return null;

  const name = str(data.name);
  const sleepTime = str(data.sleepTime);
  const wakeTime = str(data.wakeTime);
  const planStartDate = str(data.planStartDate);
  const cigarettesPerDay = num(data.cigarettesPerDay);
  const packPrice = num(data.packPrice);
  const cigarettesPerPack = num(data.cigarettesPerPack);
  const monthsToQuit = num(data.monthsToQuit);

  if (
    name === null || sleepTime === null || wakeTime === null || planStartDate === null ||
    cigarettesPerDay === null || packPrice === null ||
    cigarettesPerPack === null || monthsToQuit === null
  ) {
    return null;
  }
  if (cigarettesPerDay < 1 || cigarettesPerPack < 1 || monthsToQuit < 1 || packPrice <= 0) {
    return null;
  }

  // Los campos de la v1.1 (totalSavings, wakeUp) se ignoran: ahora viven en users/{uid}/days.
  return {
    name, cigarettesPerDay, packPrice, cigarettesPerPack, sleepTime, wakeTime, monthsToQuit, planStartDate,
  };
}

/** Acepta Timestamp de Firestore (toMillis) o un número en milisegundos. */
function toMillis(v: unknown): number | null {
  if (num(v) !== null) return v as number;
  if (isRecord(v) && typeof v.toMillis === 'function') {
    const ms = (v.toMillis as () => unknown)();
    return num(ms);
  }
  return null;
}

/** Los registros de la v1.0/v1.1 traían un campo `savings`: se ignoran (otro modelo de días). */
export function parseLog(id: string, data: unknown): CigaretteLog | null {
  if (!isRecord(data)) return null;
  if ('savings' in data) return null;
  const timestamp = toMillis(data.timestamp);
  const dayKey = str(data.dayKey);
  const status = str(data.status);
  if (timestamp === null || dayKey === null || status === null) return null;
  if (!STATUSES.includes(status as LogStatus)) return null;
  return { id, timestamp, dayKey, status: status as LogStatus, calibrating: data.calibrating === true };
}

/** El id del documento es la clave del día. */
export function parseDay(id: string, data: unknown): DaySummary | null {
  if (!isRecord(data)) return null;

  const wakeUpAt = toMillis(data.wakeUpAt);
  const smoked = num(data.smoked);
  const earlyCount = num(data.earlyCount);
  const overCount = num(data.overCount);
  const baseline = num(data.baseline);
  const target = num(data.target);
  const costPerCigCents = num(data.costPerCigCents);
  const awakeMin = num(data.awakeMin);
  const intervalMin = num(data.intervalMin);

  if (
    wakeUpAt === null || smoked === null || earlyCount === null || overCount === null ||
    baseline === null || target === null || costPerCigCents === null ||
    awakeMin === null || intervalMin === null
  ) {
    return null;
  }
  if (baseline < 1 || target < 0 || awakeMin <= 0 || intervalMin < 0 || costPerCigCents < 0) return null;

  return {
    dayKey: id,
    wakeUpAt,
    sleepAt: toMillis(data.sleepAt),
    smoked: Math.max(0, smoked),
    earlyCount: Math.max(0, earlyCount),
    overCount: Math.max(0, overCount),
    calibratingCount: Math.max(0, num(data.calibratingCount) ?? 0),
    baseline,
    target,
    costPerCigCents,
    awakeMin,
    intervalMin,
    confirmedBase: num(data.confirmedBase),
    baseDeclined: data.baseDeclined === true,
  };
}
