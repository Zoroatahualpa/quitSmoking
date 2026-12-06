import { describe, expect, it } from 'vitest';
import { parseLog, parseProfile } from './parsers';

const profile = {
  name: 'Ana', cigarettesPerDay: 20, packPrice: 5, cigarettesPerPack: 20,
  sleepTime: '23:00', wakeTime: '07:00', monthsToQuit: 3, planStartDate: '2026-12-05',
  totalSavings: 1.5, wakeUp: { dayKey: '2026-12-05', at: 123 },
};

describe('parseProfile', () => {
  it('acepta un perfil completo', () => {
    expect(parseProfile(profile)).toEqual(profile);
  });
  it('rellena lo opcional', () => {
    const { totalSavings: _t, wakeUp: _w, ...rest } = profile;
    expect(parseProfile(rest)).toMatchObject({ totalSavings: 0, wakeUp: null });
  });
  it('rechaza documentos incompletos o absurdos', () => {
    expect(parseProfile(null)).toBeNull();
    expect(parseProfile({})).toBeNull();
    expect(parseProfile({ ...profile, name: undefined })).toBeNull();
    expect(parseProfile({ ...profile, cigarettesPerDay: 0 })).toBeNull();
    expect(parseProfile({ ...profile, packPrice: -1 })).toBeNull();
    expect(parseProfile({ ...profile, monthsToQuit: NaN })).toBeNull();
  });
  it('ignora un wakeUp mal formado', () => {
    expect(parseProfile({ ...profile, wakeUp: { dayKey: 5 } })?.wakeUp).toBeNull();
  });
});

describe('parseLog', () => {
  const ts = { toMillis: () => 1234 };
  it('lee Timestamp de Firestore y números', () => {
    expect(parseLog('a', { timestamp: ts, dayKey: '2026-12-05', status: 'first', savings: 0.2 }))
      .toEqual({ id: 'a', timestamp: 1234, dayKey: '2026-12-05', status: 'first', savings: 0.2 });
    expect(parseLog('b', { timestamp: 99, dayKey: '2026-12-05', status: 'over' })?.savings).toBe(0);
  });
  it('rechaza estados desconocidos o datos incompletos', () => {
    expect(parseLog('c', { timestamp: ts, dayKey: 'x', status: 'raro' })).toBeNull();
    expect(parseLog('d', { dayKey: 'x', status: 'first' })).toBeNull();
    expect(parseLog('e', undefined)).toBeNull();
  });
});
