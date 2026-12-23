import { describe, expect, it } from 'vitest';
import {
  PLAN_TERMS_MONTHS, addDaysToKey, awakeMinFor, classifyCigarette, costPerCigaretteCents, dailyTargetFor, dayKeyDate,
  daySavings, daysBetween, effectiveBase, estimateSleepMin, formatDayKey, inferenceThresholdMin,
  intervalMinFor, nextCigaretteAt, nightsFromDays, notificationAt, parseDayKey, parseHHMM,
  planDayForTarget, planProgressPercent, planStartForDay, previewPlan, profileSleepMin, savingsCents, scheduleError, totalPlanDays, uniqueDayKey,
} from './plan';
import { formatDuration, formatInterval, formatUsd } from './format';

/** Instante en HORA LOCAL (las pruebas valen en cualquier zona horaria). */
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const MIN = 60_000;
const H = 960; // 16 h despierto (8 h de sueño)

describe('horarios del onboarding', () => {
  it('parseHHMM', () => {
    expect(parseHHMM('07:00')).toBe(420);
    expect(parseHHMM('23:59')).toBe(1439);
    expect(parseHHMM('7:05')).toBe(425);
    expect(parseHHMM('07:00:30')).toBe(420);
    for (const bad of ['', '24:00', '12:60', 'abc']) expect(parseHHMM(bad)).toBeNaN();
  });
  it('profileSleepMin: lo que la persona dice dormir', () => {
    expect(profileSleepMin({ sleepTime: '23:00', wakeTime: '07:00' })).toBe(480);
    expect(profileSleepMin({ sleepTime: '01:00', wakeTime: '07:00' })).toBe(360);
    expect(profileSleepMin({ sleepTime: '07:00', wakeTime: '07:00' })).toBe(480);
    expect(profileSleepMin({ sleepTime: 'x', wakeTime: 'y' })).toBe(480);
  });
  it('scheduleError', () => {
    expect(scheduleError('07:00', '23:00')).toBeNull();
    expect(scheduleError('10:00', '02:00')).toBeNull();
    expect(scheduleError('07:00', '07:00')).not.toBeNull();
    expect(scheduleError('07:00', '06:30')).not.toBeNull();
    expect(scheduleError('07:00', '08:00')).not.toBeNull();
    expect(scheduleError('', '23:00')).not.toBeNull();
  });
});

describe('claves de día (fecha LOCAL)', () => {
  it('formatDayKey usa el calendario local', () => {
    expect(formatDayKey(new Date(2026, 0, 9, 23, 59))).toBe('2026-01-09');
  });
  it('acepta el sufijo de día repetido', () => {
    expect(parseDayKey('2026-12-07-2')).toEqual({ y: 2026, m: 12, d: 7 });
    expect(dayKeyDate('2026-12-07-3')).toBe('2026-12-07');
    expect(parseDayKey('hola')).toBeNull();
  });
  it('daysBetween no se afecta por el horario de verano', () => {
    expect(daysBetween('2026-12-05', '2026-12-06')).toBe(1);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2);
    expect(daysBetween('2026-12-05', '2026-12-07-2')).toBe(2);
    expect(daysBetween('x', '2026-12-05')).toBe(0);
  });
  it('addDaysToKey cruza mes y año', () => {
    expect(addDaysToKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToKey('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysToKey('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('uniqueDayKey: la fecha local del Desperté, con sufijo si ya existe', () => {
    expect(uniqueDayKey(at(2026, 12, 7, 0, 30), [])).toBe('2026-12-07');
    expect(uniqueDayKey(at(2026, 12, 7, 8, 0), ['2026-12-07'])).toBe('2026-12-07-2');
    expect(uniqueDayKey(at(2026, 12, 7, 9, 0), ['2026-12-07', '2026-12-07-2'])).toBe('2026-12-07-3');
    expect(uniqueDayKey(at(2026, 12, 7, 23, 59), ['2026-12-06'])).toBe('2026-12-07');
  });
});

describe('dailyTargetFor (tope, no cuota)', () => {
  const u = { cigarettesPerDay: 20, monthsToQuit: 1 };
  const day = (n: number) => formatDayKey(new Date(2026, 11, 5 + n));
  const start = '2026-12-05';
  it('baja en línea recta y termina en 0 al cumplirse el plazo', () => {
    expect(dailyTargetFor(u, start, day(0))).toBe(20);
    expect(dailyTargetFor(u, start, day(15))).toBe(10);
    expect(dailyTargetFor(u, start, day(29))).toBe(1);
    expect(dailyTargetFor(u, start, day(30))).toBe(0);
    expect(dailyTargetFor(u, start, day(200))).toBe(0);
  });
  it('nunca sube y no llega a 0 antes de tiempo', () => {
    let prev = Infinity;
    for (let n = 0; n < 30; n++) {
      const t = dailyTargetFor(u, start, day(n));
      expect(t).toBeLessThanOrEqual(prev);
      expect(t).toBeGreaterThanOrEqual(1);
      prev = t;
    }
  });
  it('entiende un día repetido (-2) y un día anterior al inicio', () => {
    expect(dailyTargetFor(u, start, '2026-12-08-2')).toBe(dailyTargetFor(u, start, '2026-12-08'));
    expect(dailyTargetFor(u, start, '2026-11-20')).toBe(20);
  });
  it('con una base más alta: ceil(22 × (1 − 10 ÷ 90)) = 20', () => {
    expect(dailyTargetFor({ cigarettesPerDay: 22, monthsToQuit: 3 }, start, day(10))).toBe(20);
  });
  it('progreso del plan', () => {
    expect(totalPlanDays(3)).toBe(90);
    expect(planProgressPercent(start, day(15), 1)).toBe(50);
    expect(planProgressPercent(start, day(400), 1)).toBe(100);
  });
});

describe('espera fija: I = ceil(horas despierto ÷ tope)', () => {
  it('tabla de la sección 15.4 (16 h despierto)', () => {
    const table: Array<[number, number]> = [
      [20, 48], [19, 51], [18, 54], [15, 64], [12, 80], [10, 96], [8, 120], [5, 192], [3, 320], [2, 480], [1, 960],
    ];
    for (const [target, expected] of table) expect(intervalMinFor(H, target)).toBe(expected);
  });
  it('según las horas de sueño (H = 24 h − sueño)', () => {
    const sleeps: Array<[number, number, number]> = [
      [8, 48, 64], [7, 51, 68], [6, 54, 72], [5, 57, 76], [4, 60, 80],
    ];
    for (const [sleepH, t20, t15] of sleeps) {
      const awake = awakeMinFor(sleepH * 60);
      expect(intervalMinFor(awake, 20)).toBe(t20);
      expect(intervalMinFor(awake, 15)).toBe(t15);
    }
  });
  it('meta 0 no divide por cero; el piso mínimo es 5 min', () => {
    expect(intervalMinFor(H, 0)).toBe(0);
    expect(intervalMinFor(H, -3)).toBe(0);
    expect(intervalMinFor(H, 1000)).toBe(5);
    expect(intervalMinFor(H, 192)).toBe(5);
  });
  it('es constante: no depende de cuántos cigarrillos quedan', () => {
    expect(intervalMinFor(H, 10)).toBe(intervalMinFor(H, 10));
  });
});

describe('sueño estimado', () => {
  const profile = { sleepTime: '23:00', wakeTime: '07:00' };
  /** Días con el sueño dado: 3 noches de `sleepH` horas cerradas con el botón. */
  const withNights = (nights: Array<number | null>) => {
    const days = [{ wakeUpAt: at(2026, 12, 1, 7), sleepAt: null as number | null }];
    nights.forEach((n, i) => {
      const prev = days[days.length - 1];
      prev.sleepAt = n === null ? null : at(2026, 12, 2 + i, 7) - n * 60 * MIN;
      days.push({ wakeUpAt: at(2026, 12, 2 + i, 7), sleepAt: null });
    });
    return days;
  };
  it('con menos de 3 noches usa el sueño del perfil', () => {
    expect(estimateSleepMin(profile, withNights([6, 6]))).toBe(480);
    expect(estimateSleepMin(profile, [])).toBe(480);
  });
  it('con 3 o más noches con botón, usa el promedio real', () => {
    expect(estimateSleepMin(profile, withNights([6, 6, 6]))).toBe(360);
    expect(estimateSleepMin(profile, withNights([6, 7, 8]))).toBe(420);
  });
  it('las noches sin botón (inferidas) se ignoran', () => {
    expect(nightsFromDays(withNights([6, null, 6, null, 6]))).toEqual([360, 360, 360]);
    expect(estimateSleepMin(profile, withNights([6, null, 6]))).toBe(480); // solo 2 válidas
  });
  it('descarta noches raras fuera de 3 a 12 h y solo mira las últimas 7', () => {
    expect(nightsFromDays(withNights([2, 20, 6, 6, 6]))).toEqual([360, 360, 360]);
    const many = withNights([4, 4, 4, 4, 9, 9, 9, 9, 9, 9, 9]);
    expect(estimateSleepMin(profile, many)).toBe(540); // solo las últimas 7 (todas de 9 h)
  });
  it('el resultado queda entre 3 y 12 h', () => {
    expect(estimateSleepMin({ sleepTime: '03:00', wakeTime: '04:00' }, [])).toBe(180);
    expect(estimateSleepMin({ sleepTime: '04:00', wakeTime: '23:00' }, [])).toBe(720);
  });
});

describe('próximo cigarrillo: último REAL + espera', () => {
  const I = 48;
  it('cuenta desde el cigarrillo real, no desde la hora que tocaba', () => {
    const first = at(2026, 12, 7, 7, 10);
    expect(nextCigaretteAt({ lastLogAt: first, smoked: 1, target: 20, intervalMin: I })).toBe(at(2026, 12, 7, 7, 58));
    const second = at(2026, 12, 7, 8, 30); // esperó de más
    expect(nextCigaretteAt({ lastLogAt: second, smoked: 2, target: 20, intervalMin: I })).toBe(at(2026, 12, 7, 9, 18));
  });
  it('no depende de cuántos quedan ni de la hora', () => {
    const t = at(2026, 12, 7, 22, 40);
    const a = nextCigaretteAt({ lastLogAt: t, smoked: 5, target: 20, intervalMin: I });
    const b = nextCigaretteAt({ lastLogAt: t, smoked: 19, target: 20, intervalMin: I });
    expect(a).toBe(b);
  });
  it('sin cigarrillos aún, sin tope o sin espera: no hay cuenta', () => {
    expect(nextCigaretteAt({ lastLogAt: null, smoked: 0, target: 20, intervalMin: I })).toBeNull();
    expect(nextCigaretteAt({ lastLogAt: 1, smoked: 20, target: 20, intervalMin: I })).toBeNull();
    expect(nextCigaretteAt({ lastLogAt: 1, smoked: 3, target: 0, intervalMin: 0 })).toBeNull();
  });
  it('aviso: solo si queda cupo y cae antes de la hora esperada de dormir', () => {
    const now = at(2026, 12, 7, 20, 0);
    const sleep = at(2026, 12, 7, 23, 0);
    expect(notificationAt({ nextAt: at(2026, 12, 7, 21, 0), expectedSleepAt: sleep, now })).toBe(at(2026, 12, 7, 21, 0));
    expect(notificationAt({ nextAt: at(2026, 12, 7, 23, 30), expectedSleepAt: sleep, now })).toBeNull();
    expect(notificationAt({ nextAt: at(2026, 12, 7, 19, 0), expectedSleepAt: sleep, now })).toBeNull();
    expect(notificationAt({ nextAt: null, expectedSleepAt: sleep, now })).toBeNull();
  });
});

describe('classifyCigarette', () => {
  const base = { target: 10, baseline: 20, inAdjustment: false, now: 1_000_000, nextAt: null as number | null };
  it('primero, controlado, adelantado', () => {
    expect(classifyCigarette({ ...base, smokedBefore: 0 }).status).toBe('first');
    expect(classifyCigarette({ ...base, smokedBefore: 3, nextAt: base.now - 1 }).status).toBe('controlled');
    expect(classifyCigarette({ ...base, smokedBefore: 3, nextAt: base.now + 1 }).status).toBe('early');
  });
  it('sobre el tope: over con pausa', () => {
    expect(classifyCigarette({ ...base, smokedBefore: 10 })).toEqual({ status: 'over', calibrating: false, needsPause: true });
    expect(classifyCigarette({ ...base, smokedBefore: 0, target: 0 })).toEqual({ status: 'over', calibrating: false, needsPause: true });
  });
  it('sobre la base en la ventana inicial: over de ajuste, sin pausa', () => {
    const c = classifyCigarette({ ...base, target: 20, smokedBefore: 20, inAdjustment: true });
    expect(c).toEqual({ status: 'over', calibrating: true, needsPause: false });
  });
  it('por encima del tope pero por debajo de la base: over normal, con pausa', () => {
    const c = classifyCigarette({ ...base, smokedBefore: 12, inAdjustment: true });
    expect(c).toEqual({ status: 'over', calibrating: false, needsPause: true });
  });
  it('fuera de la ventana inicial, superar la base es un over normal', () => {
    const c = classifyCigarette({ ...base, target: 20, smokedBefore: 22, inAdjustment: false });
    expect(c).toEqual({ status: 'over', calibrating: false, needsPause: true });
  });
});

describe('sueño inferido: umbral', () => {
  it('max(4 h, espera + 1 h)', () => {
    expect(inferenceThresholdMin(48)).toBe(240);
    expect(inferenceThresholdMin(120)).toBe(240);
    expect(inferenceThresholdMin(320)).toBe(380); // meta 3: espera 5 h 20
    expect(inferenceThresholdMin(960)).toBe(1020);
  });
});

describe('ahorro real en centavos', () => {
  it('costo por cigarrillo = caja ÷ cigarrillos de la caja', () => {
    expect(costPerCigaretteCents({ packPrice: 10, cigarettesPerPack: 20 })).toBe(50);
    expect(costPerCigaretteCents({ packPrice: 5.5, cigarettesPerPack: 20 })).toBe(27.5);
    expect(costPerCigaretteCents({ packPrice: 5, cigarettesPerPack: 0 })).toBe(0);
  });
  it('tabla de la sección 15.5 (caja de US$10 con 20, base 20, meta 18)', () => {
    const d = { baseline: 20, target: 18, costPerCigCents: 50 };
    expect(daySavings(d, 15)).toEqual({ vsTargetCents: 150, vsHabitCents: 250 }); // A
    expect(daySavings(d, 18)).toEqual({ vsTargetCents: 0, vsHabitCents: 100 }); // B
    expect(daySavings(d, 19)).toEqual({ vsTargetCents: 0, vsHabitCents: 50 }); // C
    expect(daySavings(d, 21)).toEqual({ vsTargetCents: 0, vsHabitCents: 0 }); // D
  });
  it('un día con Desperté y 0 cigarrillos ahorra toda la base; nunca es negativo', () => {
    expect(daySavings({ baseline: 20, target: 0, costPerCigCents: 50 }, 0)).toEqual({ vsTargetCents: 0, vsHabitCents: 1000 });
    expect(savingsCents(-4, 50)).toBe(0);
  });
  it('siempre devuelve centavos enteros', () => {
    expect(Number.isInteger(savingsCents(3, 27.5))).toBe(true);
    expect(savingsCents(3, 27.5)).toBe(83);
  });
  it('formato en dólares', () => {
    expect(formatUsd(150)).toBe('$1.50');
    expect(formatUsd(0)).toBe('$0.00');
    expect(formatUsd(123456)).toBe('$1,234.56');
  });
});

describe('base efectiva (solo sube, solo en la ventana inicial)', () => {
  const day = (confirmedBase: number | null) => ({ confirmedBase });
  it('toma la mayor base confirmada', () => {
    expect(effectiveBase(20, [day(null), day(22), day(21)])).toBe(22);
  });
  it('nunca baja de la declarada', () => {
    expect(effectiveBase(20, [day(15)])).toBe(20);
  });
  it('confirmaciones después de los primeros 7 días no cuentan', () => {
    const days = Array.from({ length: 8 }, (_, i) => day(i === 7 ? 30 : null));
    expect(effectiveBase(20, days)).toBe(20);
  });
});

describe('formatos', () => {
  it('formatInterval y formatDuration', () => {
    expect(formatInterval(48)).toBe('48 min');
    expect(formatInterval(320)).toBe('5 h 20 min');
    expect(formatInterval(480)).toBe('8 h');
    expect(formatDuration(3_725_000)).toBe('1:02:05');
    expect(formatDuration(65_000)).toBe('01:05');
  });
});

describe('editar el plan: retroceder el día y cambiar el plazo', () => {
  it('planStartForDay mueve el inicio para que el día de referencia sea el día N del plan', () => {
    expect(planStartForDay('2026-12-10', 1)).toBe('2026-12-10');
    expect(planStartForDay('2026-12-10', 5)).toBe('2026-12-06');
    expect(planStartForDay('2026-12-10-2', 11)).toBe('2026-11-30');   // día repetido y cruce de mes
  });

  it('retroceder el día sube el tope y avanzar lo baja', () => {
    const at10 = previewPlan({ baseline: 20, monthsToQuit: 1, planDay: 11, refDayKey: '2026-12-05', awakeMin: 960 });
    expect(at10.target).toBe(14);               // día 11 de 30
    const back = previewPlan({ baseline: 20, monthsToQuit: 1, planDay: 5, refDayKey: '2026-12-05', awakeMin: 960 });
    expect(back.target).toBe(18);
    expect(back.intervalMin).toBe(54);
    expect(back.planStartDate).toBe('2026-12-01');
    const ahead = previewPlan({ baseline: 20, monthsToQuit: 1, planDay: 25, refDayKey: '2026-12-05', awakeMin: 960 });
    expect(ahead.target).toBe(4);
  });

  it('muestra la fecha en la que el tope llega a 0', () => {
    const v = previewPlan({ baseline: 20, monthsToQuit: 3, planDay: 1, refDayKey: '2026-12-05', awakeMin: 960 });
    expect(v.totalDays).toBe(90);
    expect(v.quitDateKey).toBe('2027-03-05');
    expect(dailyTargetFor({ cigarettesPerDay: 20, monthsToQuit: 3 }, v.planStartDate, v.quitDateKey)).toBe(0);
  });

  it('alargar el plazo con el mismo día del plan sube el tope (por eso existe "mantener mi tope")', () => {
    const short = previewPlan({ baseline: 20, monthsToQuit: 1, planDay: 11, refDayKey: '2026-12-05', awakeMin: 960 });
    const long = previewPlan({ baseline: 20, monthsToQuit: 3, planDay: 11, refDayKey: '2026-12-05', awakeMin: 960 });
    expect(long.target).toBeGreaterThan(short.target);
  });

  it('planDayForTarget: el primer día del plan con ese tope o menos', () => {
    expect(planDayForTarget(20, 1, 14)).toBe(10);   // día 10: 20 × 21 ÷ 30 = 14 exacto
    expect(planDayForTarget(20, 3, 14)).toBe(28);
    expect(planDayForTarget(20, 6, 14)).toBe(55);
  });

  it('mantener el tope de hoy al cambiar el plazo deja el mismo tope', () => {
    for (const months of PLAN_TERMS_MONTHS) {
      for (const keep of [20, 17, 14, 9, 5, 1]) {
        const day = planDayForTarget(20, months, keep);
        const v = previewPlan({ baseline: 20, monthsToQuit: months, planDay: day, refDayKey: '2026-12-05', awakeMin: 960 });
        expect(v.target).toBeLessThanOrEqual(keep);
        if (day > 1) {
          // y un día antes el tope sería mayor: es el primer día que cumple
          const before = previewPlan({ baseline: 20, monthsToQuit: months, planDay: day - 1, refDayKey: '2026-12-05', awakeMin: 960 });
          expect(before.target).toBeGreaterThan(keep);
        }
      }
    }
  });

  it('casos límite de planDayForTarget', () => {
    expect(planDayForTarget(20, 1, 20)).toBe(1);      // ya es el tope inicial
    expect(planDayForTarget(20, 1, 25)).toBe(1);
    expect(planDayForTarget(20, 1, 0)).toBe(30);      // tope 0 → último día del plan
  });

  it('plazos disponibles', () => {
    expect([...PLAN_TERMS_MONTHS]).toEqual([1, 2, 3, 4, 6, 9, 12]);
  });
});

describe('formatos del plan', () => {
  it('plazo y fecha larga', async () => {
    const { formatDateLong, formatTerm } = await import('./format');
    expect(formatTerm(1)).toBe('1 mes');
    expect(formatTerm(6)).toBe('6 meses');
    expect(formatDateLong('2027-03-05')).toMatch(/2027/);
    expect(formatDateLong('2027-03-05-2')).toMatch(/2027/);
    expect(formatDateLong('xx')).toBe('xx');
  });
});
