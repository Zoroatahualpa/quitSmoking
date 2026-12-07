import { describe, expect, it } from 'vitest';
import type { UserData } from '../types';
import {
  classifyCigarette, costPerCigarette, dailyTargetFor, dayKeyAt, dayWindow, daysBetween,
  formatDayKey, nextAllowedAt, parseHHMM, planProgressPercent, savingsForGap, scheduleError,
  scheduleOf, totalPlanDays,
} from './plan';

/** Instante en HORA LOCAL (las pruebas valen en cualquier zona horaria). */
const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();
const MIN = 60_000;

const user: UserData = {
  name: 'Ana',
  cigarettesPerDay: 20,
  packPrice: 5,
  cigarettesPerPack: 20,
  sleepTime: '23:00',
  wakeTime: '07:00',
  monthsToQuit: 1,
};

describe('parseHHMM', () => {
  it('lee horas válidas', () => {
    expect(parseHHMM('07:00')).toBe(420);
    expect(parseHHMM('23:59')).toBe(1439);
    expect(parseHHMM('7:05')).toBe(425);
    expect(parseHHMM('07:00:30')).toBe(420);
  });
  it('rechaza lo inválido', () => {
    expect(parseHHMM('')).toBeNaN();
    expect(parseHHMM('24:00')).toBeNaN();
    expect(parseHHMM('12:60')).toBeNaN();
    expect(parseHHMM('abc')).toBeNaN();
  });
});

describe('scheduleOf', () => {
  it('23:00 → 07:00: 16 h despierto y el día cambia a medianoche', () => {
    const s = scheduleOf(user);
    expect(s.activeMin).toBe(960);
    expect(s.sleepWindowMin).toBe(480);
    expect(s.rolloverMin).toBe(0);
  });
  it('si duermes antes de medianoche o justo a medianoche, el día cambia a medianoche', () => {
    expect(scheduleOf({ sleepTime: '20:00', wakeTime: '04:00' }).rolloverMin).toBe(0);
    expect(scheduleOf({ sleepTime: '00:00', wakeTime: '08:00' }).rolloverMin).toBe(0);
  });
  it('noctámbulo 02:00 → 10:00: a medianoche sigue despierto, el día cambia a mitad del sueño (06:00)', () => {
    const s = scheduleOf({ sleepTime: '02:00', wakeTime: '10:00' });
    expect(s.activeMin).toBe(960);
    expect(s.rolloverMin).toBe(360);
    expect(scheduleOf({ sleepTime: '00:30', wakeTime: '08:30' }).rolloverMin).toBe(270);
  });
  it('turno de noche 09:00 → 17:00: cambia a mitad del sueño (13:00)', () => {
    expect(scheduleOf({ sleepTime: '09:00', wakeTime: '17:00' }).rolloverMin).toBe(780);
  });
  it('horarios iguales se corrigen a 8 h de sueño', () => {
    const s = scheduleOf({ sleepTime: '07:00', wakeTime: '07:00' });
    expect(s.sleepWindowMin).toBe(480);
  });
  it('valores inválidos usan 07:00 / 23:00', () => {
    const s = scheduleOf({ sleepTime: 'x', wakeTime: 'y' });
    expect(s.wakeMin).toBe(420);
    expect(s.sleepMin).toBe(1380);
  });
});

describe('scheduleError', () => {
  it('acepta un horario normal', () => {
    expect(scheduleError('07:00', '23:00')).toBeNull();
    expect(scheduleError('10:00', '02:00')).toBeNull();
  });
  it('rechaza horarios imposibles', () => {
    expect(scheduleError('07:00', '07:00')).not.toBeNull();
    expect(scheduleError('07:00', '06:30')).not.toBeNull(); // 30 min de sueño
    expect(scheduleError('07:00', '08:00')).not.toBeNull(); // solo 1 h despierto
    expect(scheduleError('', '23:00')).not.toBeNull();
  });
});

describe('dayKeyAt con el horario normal (cambia a medianoche)', () => {
  const rollover = scheduleOf(user).rolloverMin;
  it('a las 00:50 ya es otro día: la cuenta de cigarrillos empieza de cero', () => {
    expect(dayKeyAt(at(2026, 12, 5, 23, 59), rollover)).toBe('2026-12-05');
    expect(dayKeyAt(at(2026, 12, 6, 0, 0), rollover)).toBe('2026-12-06');
    expect(dayKeyAt(at(2026, 12, 6, 0, 50), rollover)).toBe('2026-12-06');
  });
  it('la tarde y la noche no cambian de día (el bug de UTC lo cambiaba a las 19-21 h)', () => {
    expect(dayKeyAt(at(2026, 12, 5, 19, 30), rollover)).toBe('2026-12-05');
    expect(dayKeyAt(at(2026, 12, 5, 21, 30), rollover)).toBe('2026-12-05');
  });
});

describe('dayKeyAt con corte a las 03:00 (quien se duerme pasada la medianoche)', () => {
  const rollover = 180; // 03:00
  it('la noche NO cambia de día (el bug de UTC lo cambiaba a las 19-21 h)', () => {
    expect(dayKeyAt(at(2026, 12, 5, 19, 30), rollover)).toBe('2026-12-05');
    expect(dayKeyAt(at(2026, 12, 5, 21, 30), rollover)).toBe('2026-12-05');
    expect(dayKeyAt(at(2026, 12, 5, 23, 59), rollover)).toBe('2026-12-05');
  });
  it('después de medianoche sigue siendo el mismo día hasta la hora de corte', () => {
    expect(dayKeyAt(at(2026, 12, 6, 0, 30), rollover)).toBe('2026-12-05');
    expect(dayKeyAt(at(2026, 12, 6, 2, 59), rollover)).toBe('2026-12-05');
    expect(dayKeyAt(at(2026, 12, 6, 3, 0), rollover)).toBe('2026-12-06');
  });
  it('cruza fin de mes y de año', () => {
    expect(dayKeyAt(at(2026, 12, 1, 1, 0), rollover)).toBe('2026-11-30');
    expect(dayKeyAt(at(2027, 1, 1, 0, 30), rollover)).toBe('2026-12-31');
    expect(dayKeyAt(at(2028, 3, 1, 1, 0), rollover)).toBe('2028-02-29'); // bisiesto
  });
  it('formatDayKey usa el calendario local', () => {
    expect(formatDayKey(new Date(2026, 0, 9, 23, 59))).toBe('2026-01-09');
  });
});

describe('daysBetween', () => {
  it('cuenta días de calendario', () => {
    expect(daysBetween('2026-12-05', '2026-12-05')).toBe(0);
    expect(daysBetween('2026-12-05', '2026-12-06')).toBe(1);
    expect(daysBetween('2026-11-30', '2026-12-02')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
  });
  it('no se afecta por el cambio de horario de verano', () => {
    expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-11-02')).toBe(9);
  });
  it('claves inválidas dan 0', () => {
    expect(daysBetween('x', '2026-12-05')).toBe(0);
  });
});

describe('dayWindow', () => {
  it('despertar y dormir el mismo día calendario', () => {
    const w = dayWindow('2026-12-05', scheduleOf(user));
    expect(w.wakeAt).toBe(at(2026, 12, 5, 7, 0));
    expect(w.sleepAt).toBe(at(2026, 12, 5, 23, 0));
  });
  it('si duermes pasada la medianoche, dormir cae al día siguiente', () => {
    const w = dayWindow('2026-12-05', scheduleOf({ sleepTime: '02:00', wakeTime: '10:00' }));
    expect(w.wakeAt).toBe(at(2026, 12, 5, 10, 0));
    expect(w.sleepAt).toBe(at(2026, 12, 6, 2, 0));
  });
});

describe('dailyTargetFor', () => {
  const start = '2026-12-01';
  const day = (n: number) => formatDayKey(new Date(2026, 11, 1 + n));
  it('empieza en el consumo habitual y termina en 0 al cumplirse el plazo', () => {
    expect(dailyTargetFor(user, start, day(0))).toBe(20);
    expect(dailyTargetFor(user, start, day(15))).toBe(10);
    expect(dailyTargetFor(user, start, day(29))).toBe(1);
    expect(dailyTargetFor(user, start, day(30))).toBe(0);
    expect(dailyTargetFor(user, start, day(200))).toBe(0);
  });
  it('nunca sube y nunca llega a 0 antes de tiempo', () => {
    let prev = Infinity;
    for (let n = 0; n < 30; n++) {
      const t = dailyTargetFor(user, start, day(n));
      expect(t).toBeLessThanOrEqual(prev);
      expect(t).toBeGreaterThanOrEqual(1);
      prev = t;
    }
  });
  it('un día anterior al inicio cuenta como día 0', () => {
    expect(dailyTargetFor(user, start, '2026-11-20')).toBe(20);
  });
  it('totalPlanDays y progreso', () => {
    expect(totalPlanDays(3)).toBe(90);
    expect(planProgressPercent(start, day(15), 1)).toBe(50);
    expect(planProgressPercent(start, day(400), 1)).toBe(100);
  });
});

describe('nextAllowedAt', () => {
  const sched = scheduleOf(user);
  const sleepAt = at(2026, 12, 5, 23, 0);
  const wakeAt = at(2026, 12, 5, 7, 0);

  it('yendo a tiempo equivale a repartir el día en partes iguales', () => {
    // meta 10, primer cigarrillo al despertar → 960/10 = 96 min
    const first = nextAllowedAt({ lastLogAt: wakeAt, smokedToday: 1, target: 10, sleepAt, activeMin: sched.activeMin });
    expect(first).toBe(wakeAt + 96 * MIN);
    // segundo cigarrillo justo cuando toca → el intervalo sigue siendo 96
    const second = nextAllowedAt({ lastLogAt: first!, smokedToday: 2, target: 10, sleepAt, activeMin: sched.activeMin });
    expect(second).toBe(first! + 96 * MIN);
  });
  it('si empiezas tarde, reparte lo que queda del día', () => {
    const late = at(2026, 12, 5, 10, 0); // 780 min hasta dormir
    const next = nextAllowedAt({ lastLogAt: late, smokedToday: 1, target: 10, sleepAt, activeMin: sched.activeMin });
    expect(next).toBe(late + 78 * MIN);
  });
  it('si te adelantas, la siguiente espera es más larga', () => {
    const early = wakeAt + 30 * MIN; // fumó 2.º a los 30 min en vez de a los 96
    const next = nextAllowedAt({ lastLogAt: early, smokedToday: 2, target: 10, sleepAt, activeMin: sched.activeMin });
    expect((next! - early) / MIN).toBeGreaterThan(96);
  });
  it('sin cigarrillos restantes devuelve null', () => {
    expect(nextAllowedAt({ lastLogAt: wakeAt, smokedToday: 10, target: 10, sleepAt, activeMin: 960 })).toBeNull();
    expect(nextAllowedAt({ lastLogAt: wakeAt, smokedToday: 3, target: 0, sleepAt, activeMin: 960 })).toBeNull();
  });
  it('pasada la hora de dormir usa el intervalo nominal', () => {
    const night = at(2026, 12, 5, 23, 30);
    const next = nextAllowedAt({ lastLogAt: night, smokedToday: 5, target: 10, sleepAt, activeMin: 960 });
    expect(next).toBe(night + 96 * MIN);
  });
  it('respeta el intervalo mínimo', () => {
    const nearBed = sleepAt - 1 * MIN;
    const next = nextAllowedAt({ lastLogAt: nearBed, smokedToday: 1, target: 50, sleepAt, activeMin: 960 });
    expect(next).toBe(nearBed + 5 * MIN);
  });
});

describe('classifyCigarette', () => {
  const now = 1_000_000;
  it('primero, controlado, adelantado y fuera de meta', () => {
    expect(classifyCigarette({ smokedBefore: 0, target: 5, now, nextAllowed: null })).toBe('first');
    expect(classifyCigarette({ smokedBefore: 2, target: 5, now, nextAllowed: now - 1 })).toBe('controlled');
    expect(classifyCigarette({ smokedBefore: 2, target: 5, now, nextAllowed: now + 1 })).toBe('early');
    expect(classifyCigarette({ smokedBefore: 5, target: 5, now, nextAllowed: null })).toBe('over');
    expect(classifyCigarette({ smokedBefore: 0, target: 0, now, nextAllowed: null })).toBe('over');
  });
});

describe('ahorro', () => {
  it('cuesta 0.25 por cigarrillo (paquete de 20 a 5)', () => {
    expect(costPerCigarette(user)).toBe(0.25);
  });
  it('no ahorras si esperas lo mismo que antes o menos', () => {
    // hábito: 960 min / 20 = 48 min entre cigarrillos
    expect(savingsForGap(user, 0)).toBe(0);
    expect(savingsForGap(user, 20)).toBe(0);
    expect(savingsForGap(user, 48)).toBe(0);
  });
  it('esperar el doble que antes evita un cigarrillo', () => {
    expect(savingsForGap(user, 96)).toBe(0.25);
    expect(savingsForGap(user, 144)).toBe(0.5);
  });
  it('un día completo siguiendo la meta de 10 ahorra (20-10) × costo menos el primero', () => {
    // 1.º al despertar (0), luego 9 esperas de 96 min = 9 × 0.25
    let total = savingsForGap(user, 0);
    for (let i = 0; i < 9; i++) total += savingsForGap(user, 96);
    expect(total).toBeCloseTo(2.25, 6);
  });
  it('datos raros no rompen', () => {
    expect(savingsForGap({ ...user, cigarettesPerDay: 0 }, 100)).toBe(0);
    expect(costPerCigarette({ packPrice: 5, cigarettesPerPack: 0 })).toBe(0);
  });
});
