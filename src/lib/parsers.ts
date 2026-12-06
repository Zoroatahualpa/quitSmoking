// Convierte lo que llega de Firestore (tipos sueltos) en objetos con forma segura.
// Si falta algo esencial devuelve null en vez de romper la pantalla.
import type { CigaretteLog, LogStatus, Profile, WakeUp } from '../types';

const STATUSES: readonly LogStatus[] = ['first', 'controlled', 'early', 'over'];

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

function parseWakeUp(v: unknown): WakeUp | null {
  if (!isRecord(v)) return null;
  const dayKey = str(v.dayKey);
  const at = num(v.at);
  return dayKey !== null && at !== null ? { dayKey, at } : null;
}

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

  return {
    name,
    cigarettesPerDay,
    packPrice,
    cigarettesPerPack,
    sleepTime,
    wakeTime,
    monthsToQuit,
    planStartDate,
    totalSavings: num(data.totalSavings) ?? 0,
    wakeUp: parseWakeUp(data.wakeUp),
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

export function parseLog(id: string, data: unknown): CigaretteLog | null {
  if (!isRecord(data)) return null;
  const timestamp = toMillis(data.timestamp);
  const dayKey = str(data.dayKey);
  const status = str(data.status);
  if (timestamp === null || dayKey === null || status === null) return null;
  if (!STATUSES.includes(status as LogStatus)) return null;
  return { id, timestamp, dayKey, status: status as LogStatus, savings: num(data.savings) ?? 0 };
}
