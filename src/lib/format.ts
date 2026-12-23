// Formatos de texto para pantalla y para el Coach.

const usd = new Intl.NumberFormat('es-US', { style: 'currency', currency: 'USD' });

/** 150 → "$1.50". La moneda es siempre USD. */
export const formatUsd = (cents: number): string => usd.format(cents / 100);

/** 3725000 ms → "1:02:05". */
export function formatDuration(ms: number): string {
  const s = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h > 0 ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/** 48 → "48 min"; 320 → "5 h 20 min"; 480 → "8 h". */
export function formatInterval(min: number): string {
  if (min < 120) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export const formatClock = (ms: number): string =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** 1 → "1 mes"; 6 → "6 meses". */
export const formatTerm = (months: number): string => `${months} ${months === 1 ? 'mes' : 'meses'}`;

/** "2026-12-07" → "7 de diciembre de 2026" (en el idioma del teléfono). */
export function formatDateLong(dayKey: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dayKey);
  if (!m) return dayKey;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString([], {
    day: 'numeric', month: 'long', year: 'numeric',
  });
}
