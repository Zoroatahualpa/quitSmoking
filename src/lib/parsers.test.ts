import { describe, expect, it } from 'vitest';
import { parseDay, parseLog, parseProfile } from './parsers';

const profile = {
  name: 'Ana', cigarettesPerDay: 20, packPrice: 5, cigarettesPerPack: 20,
  sleepTime: '23:00', wakeTime: '07:00', monthsToQuit: 3, planStartDate: '2026-12-05',
};

describe('parseProfile', () => {
  it('acepta un perfil completo', () => {
    expect(parseProfile(profile)).toEqual(profile);
  });
  it('ignora los campos de la v1.1 (totalSavings, wakeUp)', () => {
    const parsed = parseProfile({ ...profile, totalSavings: 4.2, wakeUp: { dayKey: 'x', at: 1 } });
    expect(parsed).toEqual(profile);
    expect(parsed).not.toHaveProperty('totalSavings');
  });
  it('rechaza documentos incompletos o absurdos', () => {
    expect(parseProfile(null)).toBeNull();
    expect(parseProfile({})).toBeNull();
    expect(parseProfile({ ...profile, name: undefined })).toBeNull();
    expect(parseProfile({ ...profile, cigarettesPerDay: 0 })).toBeNull();
    expect(parseProfile({ ...profile, packPrice: -1 })).toBeNull();
    expect(parseProfile({ ...profile, monthsToQuit: NaN })).toBeNull();
  });
});

describe('parseLog', () => {
  const ts = { toMillis: () => 1234 };
  it('lee Timestamp de Firestore y números', () => {
    expect(parseLog('a', { timestamp: ts, dayKey: '2026-12-05', status: 'first' }))
      .toEqual({ id: 'a', timestamp: 1234, dayKey: '2026-12-05', status: 'first', calibrating: false });
    expect(parseLog('b', { timestamp: 99, dayKey: '2026-12-05', status: 'over', calibrating: true })?.calibrating).toBe(true);
  });
  it('ignora los registros viejos (v1.0/v1.1), que traían savings', () => {
    expect(parseLog('v', { timestamp: ts, dayKey: '2026-12-05', status: 'first', savings: 0.2 })).toBeNull();
  });
  it('rechaza estados desconocidos o datos incompletos', () => {
    expect(parseLog('c', { timestamp: ts, dayKey: 'x', status: 'raro' })).toBeNull();
    expect(parseLog('d', { dayKey: 'x', status: 'first' })).toBeNull();
    expect(parseLog('e', undefined)).toBeNull();
  });
});

describe('parseDay', () => {
  const day = {
    wakeUpAt: { toMillis: () => 1000 }, sleepAt: null, smoked: 3, earlyCount: 1, overCount: 0,
    baseline: 20, target: 18, costPerCigCents: 50, awakeMin: 960, intervalMin: 54,
  };
  it('lee un día y rellena lo opcional', () => {
    expect(parseDay('2026-12-05', day)).toEqual({
      dayKey: '2026-12-05', wakeUpAt: 1000, sleepAt: null, smoked: 3, earlyCount: 1, overCount: 0,
      calibratingCount: 0, baseline: 20, target: 18, costPerCigCents: 50, awakeMin: 960,
      intervalMin: 54, confirmedBase: null, baseDeclined: false,
    });
  });
  it('lee sleepAt, confirmedBase y baseDeclined cuando existen', () => {
    const d = parseDay('x', { ...day, sleepAt: 5000, confirmedBase: 22, baseDeclined: true, calibratingCount: 2 });
    expect(d).toMatchObject({ sleepAt: 5000, confirmedBase: 22, baseDeclined: true, calibratingCount: 2 });
  });
  it('un contador negativo (por un deshacer fuera de orden) se corrige a 0', () => {
    expect(parseDay('x', { ...day, smoked: -1 })?.smoked).toBe(0);
  });
  it('rechaza días incompletos o absurdos', () => {
    expect(parseDay('x', null)).toBeNull();
    expect(parseDay('x', { ...day, wakeUpAt: undefined })).toBeNull();
    expect(parseDay('x', { ...day, baseline: 0 })).toBeNull();
    expect(parseDay('x', { ...day, awakeMin: 0 })).toBeNull();
  });
});
