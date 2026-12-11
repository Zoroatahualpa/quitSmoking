import { describe, expect, it } from 'vitest';
import type { CigaretteLog, DaySummary, Profile } from '../types';
import {
  buildNewDay, deriveCycle, lastActivityAt, latestDayClosure, pendingBaseQuestion, planCigarette,
  previewNextDay,
} from './cycle';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();

const profile: Profile = {
  name: 'Ana', cigarettesPerDay: 20, packPrice: 10, cigarettesPerPack: 20,
  sleepTime: '23:00', wakeTime: '07:00', monthsToQuit: 1, planStartDate: '2026-12-05',
};

const mkDay = (over: Partial<DaySummary> = {}): DaySummary => ({
  dayKey: '2026-12-05', wakeUpAt: at(2026, 12, 5, 7, 0), sleepAt: null,
  smoked: 0, earlyCount: 0, overCount: 0, calibratingCount: 0,
  baseline: 20, target: 20, costPerCigCents: 50, awakeMin: 960, intervalMin: 48,
  confirmedBase: null, baseDeclined: false, ...over,
});

const mkLog = (id: string, timestamp: number, status: CigaretteLog['status'] = 'controlled', calibrating = false): CigaretteLog =>
  ({ id, timestamp, dayKey: '2026-12-05', status, calibrating });

describe('Desperté: el día nuevo congela sus valores', () => {
  it('primer día: base declarada, tope, 16 h despierto y 48 min de espera', () => {
    const d = buildNewDay(profile, [], at(2026, 12, 5, 7, 0));
    expect(d).toMatchObject({
      dayKey: '2026-12-05', sleepAt: null, smoked: 0, baseline: 20, target: 20,
      costPerCigCents: 50, awakeMin: 960, intervalMin: 48, confirmedBase: null, baseDeclined: false,
    });
  });
  it('con 6 h de sueño y meta 20 la espera es de 54 min', () => {
    const p = { ...profile, sleepTime: '01:00', wakeTime: '07:00' };
    const d = buildNewDay(p, [], at(2026, 12, 5, 7, 0));
    expect(d.awakeMin).toBe(1080);
    expect(d.intervalMin).toBe(54);
  });
  it('aprende del sueño real: 3 noches de 6 h con botón', () => {
    const days = [
      mkDay({ dayKey: '2026-12-05', wakeUpAt: at(2026, 12, 5, 7), sleepAt: at(2026, 12, 6, 1) }),
      mkDay({ dayKey: '2026-12-06', wakeUpAt: at(2026, 12, 6, 7), sleepAt: at(2026, 12, 7, 1) }),
      mkDay({ dayKey: '2026-12-07', wakeUpAt: at(2026, 12, 7, 7), sleepAt: at(2026, 12, 8, 1) }),
      mkDay({ dayKey: '2026-12-08', wakeUpAt: at(2026, 12, 8, 7), sleepAt: null }),
    ];
    const d = buildNewDay(profile, days, at(2026, 12, 9, 7));
    expect(d.awakeMin).toBe(1080); // 24 h − 6 h
  });
  it('dos Desperté el mismo día no se pisan: clave con sufijo', () => {
    const first = buildNewDay(profile, [], at(2026, 12, 7, 0, 30));
    const second = buildNewDay(profile, [first], at(2026, 12, 7, 8, 0));
    expect(first.dayKey).toBe('2026-12-07');
    expect(second.dayKey).toBe('2026-12-07-2');
  });
  it('el tope baja con los días y la espera sube', () => {
    const d = buildNewDay(profile, [mkDay()], at(2026, 12, 8, 7)); // día 3 del plan → meta 18
    expect(d.target).toBe(18);
    expect(d.intervalMin).toBe(54);
  });
  it('un Desperté con la base ajustada parte de la nueva base', () => {
    const days = [mkDay({ confirmedBase: 22 })];
    const d = buildNewDay(profile, days, at(2026, 12, 6, 7));
    expect(d.baseline).toBe(22);
    expect(d.target).toBe(22); // día 2 del plan con base 22: ceil(22 × 29/30) = 22
  });
});

describe('cierre del día', () => {
  it('con el botón: sleepAt manda', () => {
    const day = mkDay({ sleepAt: at(2026, 12, 5, 23, 0) });
    expect(latestDayClosure(day, [], at(2026, 12, 5, 23, 5))).toEqual({
      closedBy: 'button', sleepStartAt: at(2026, 12, 5, 23, 0),
    });
  });
  it('inferido: medianoche cruzada y 4 h sin actividad (último a las 22:30 → 02:30)', () => {
    const logs = [mkLog('a', at(2026, 12, 5, 22, 30))];
    const day = mkDay({ smoked: 1 });
    expect(latestDayClosure(day, logs, at(2026, 12, 6, 2, 29)).closedBy).toBeNull();
    const r = latestDayClosure(day, logs, at(2026, 12, 6, 2, 30));
    expect(r).toEqual({ closedBy: 'inferred', sleepStartAt: at(2026, 12, 5, 22, 30) });
  });
  it('sin medianoche cruzada no se infiere, aunque pasen más de 4 h', () => {
    const logs = [mkLog('a', at(2026, 12, 5, 8, 0))];
    expect(latestDayClosure(mkDay(), logs, at(2026, 12, 5, 21, 0)).closedBy).toBeNull();
  });
  it('con una espera grande el umbral pasa a espera + 1 h (meta 3: 5 h 20 → 6 h 20)', () => {
    const day = mkDay({ target: 3, intervalMin: 320, smoked: 1 });
    const logs = [mkLog('a', at(2026, 12, 5, 21, 0))];
    expect(latestDayClosure(day, logs, at(2026, 12, 6, 1, 0)).closedBy).toBeNull(); // 4 h
    expect(latestDayClosure(day, logs, at(2026, 12, 6, 3, 19)).closedBy).toBeNull(); // 6 h 19
    expect(latestDayClosure(day, logs, at(2026, 12, 6, 3, 20)).closedBy).toBe('inferred'); // 6 h 20 justas
  });
  it('un registro nuevo cancela la inferencia', () => {
    const day = mkDay({ smoked: 2 });
    const logs = [mkLog('a', at(2026, 12, 5, 22, 30)), mkLog('b', at(2026, 12, 6, 2, 31))];
    expect(latestDayClosure(day, logs, at(2026, 12, 6, 2, 32)).closedBy).toBeNull();
  });
  it('sin registros cuenta desde el Desperté', () => {
    expect(lastActivityAt(mkDay(), [])).toBe(at(2026, 12, 5, 7, 0));
  });
});

describe('planCigarette: qué pasa al registrar', () => {
  const day = mkDay({ smoked: 1, intervalMin: 48 });
  it('el primero del día', () => {
    expect(planCigarette({ day: mkDay(), ordinal: 1, logs: [], now: at(2026, 12, 5, 7, 10) }))
      .toMatchObject({ status: 'first', needsPause: false, nextAt: null });
  });
  it('a tiempo es controlado; antes de tiempo es early y reinicia la cuenta', () => {
    const logs = [mkLog('a', at(2026, 12, 5, 7, 10), 'first')];
    expect(planCigarette({ day, ordinal: 1, logs, now: at(2026, 12, 5, 7, 58) }).status).toBe('controlled');
    const early = planCigarette({ day, ordinal: 1, logs, now: at(2026, 12, 5, 7, 30) });
    expect(early.status).toBe('early');
    expect(early.nextAt).toBe(at(2026, 12, 5, 7, 58));
  });
  it('con el tope alcanzado: over con pausa', () => {
    const d = mkDay({ target: 2, baseline: 20, smoked: 2 });
    const logs = [mkLog('a', 1), mkLog('b', 2)];
    expect(planCigarette({ day: d, ordinal: 10, logs, now: 3 })).toMatchObject({ status: 'over', calibrating: false, needsPause: true });
  });
  it('base 20 y meta 20, ventana inicial: el 21.º es de ajuste, sin pausa', () => {
    const logs = Array.from({ length: 20 }, (_, i) => mkLog(`l${i}`, at(2026, 12, 5, 7, i)));
    const p = planCigarette({ day: mkDay({ smoked: 20 }), ordinal: 1, logs, now: at(2026, 12, 5, 20, 0) });
    expect(p).toMatchObject({ status: 'over', calibrating: true, needsPause: false });
    const q = planCigarette({ day: mkDay({ smoked: 20 }), ordinal: 8, logs, now: at(2026, 12, 5, 20, 0) });
    expect(q).toMatchObject({ status: 'over', calibrating: false, needsPause: true });
  });
});

describe('pregunta de punto de partida', () => {
  const closed = (smoked: number, extra: Partial<DaySummary> = {}) => mkDay({ smoked, ...extra });
  it('día cerrado con más que la base, dentro de la ventana: pregunta', () => {
    expect(pendingBaseQuestion(20, [closed(22)], true, 22)).toEqual({ dayKey: '2026-12-05', smoked: 22, baseline: 20 });
  });
  it('si el día sigue abierto no se pregunta', () => {
    expect(pendingBaseQuestion(20, [closed(22)], false, 22)).toBeNull();
  });
  it('si fumó igual o menos que la base no se pregunta', () => {
    expect(pendingBaseQuestion(20, [closed(20)], true, 20)).toBeNull();
  });
  it('respondida (sí o no) deja de preguntarse', () => {
    expect(pendingBaseQuestion(20, [closed(22, { confirmedBase: 22 })], true, 22)).toBeNull();
    expect(pendingBaseQuestion(20, [closed(22, { baseDeclined: true })], true, 22)).toBeNull();
  });
  it('pasados los primeros 7 días no se ofrece', () => {
    const days = Array.from({ length: 8 }, (_, i) => mkDay({ dayKey: `2026-12-${10 + i}`, smoked: i === 7 ? 30 : 0 }));
    expect(pendingBaseQuestion(20, days, true, 30)).toBeNull();
  });
  it('si ya subió la base a 22, un día de 21 ya no pregunta', () => {
    const days = [closed(21, { dayKey: '2026-12-05' }), closed(22, { dayKey: '2026-12-06', confirmedBase: 22 })];
    expect(pendingBaseQuestion(20, days, true, 22)).toBeNull();
  });
  it('sin respuesta, la pregunta sigue pendiente aunque haya un día nuevo', () => {
    const days = [closed(22, { dayKey: '2026-12-05' }), mkDay({ dayKey: '2026-12-06' })];
    expect(pendingBaseQuestion(20, days, false, 0)).toMatchObject({ dayKey: '2026-12-05', smoked: 22 });
  });
});

describe('deriveCycle', () => {
  it('usuario nuevo: durmiendo, sin día, con la vista previa de hoy', () => {
    const v = deriveCycle(profile, [], [], at(2026, 12, 5, 9, 0));
    expect(v.phase).toBe('sleeping');
    expect(v.latest).toBeNull();
    expect(v.preview).toMatchObject({ dateKey: '2026-12-05', target: 20, intervalMin: 48, planDay: 1 });
    expect(v.totalSavedCents).toBe(0);
  });

  it('día abierto: la espera es la misma pase lo que pase (sección 15.8)', () => {
    const day = mkDay();
    const l1 = [mkLog('a', at(2026, 12, 5, 7, 10), 'first')];
    const v1 = deriveCycle(profile, [day], l1, at(2026, 12, 5, 7, 20));
    expect(v1.phase).toBe('awake');
    expect(v1.latest!.nextAt).toBe(at(2026, 12, 5, 7, 58));
    const l2 = [...l1, mkLog('b', at(2026, 12, 5, 8, 30))];
    const v2 = deriveCycle(profile, [day], l2, at(2026, 12, 5, 8, 31));
    expect(v2.latest!.nextAt).toBe(at(2026, 12, 5, 9, 18));
  });

  it('antes del primer cigarrillo no hay cuenta ni aviso', () => {
    const v = deriveCycle(profile, [mkDay()], [], at(2026, 12, 5, 7, 5));
    expect(v.latest!.nextAt).toBeNull();
    expect(v.latest!.notifyAt).toBeNull();
  });

  it('el aviso se programa solo si cae antes de la hora esperada de dormir', () => {
    const day = mkDay(); // dormir previsto: 07:00 + 16 h = 23:00
    const early = deriveCycle(profile, [day], [mkLog('a', at(2026, 12, 5, 21, 0))], at(2026, 12, 5, 21, 5));
    expect(early.latest!.notifyAt).toBe(at(2026, 12, 5, 21, 48));
    const late = deriveCycle(profile, [day], [mkLog('a', at(2026, 12, 5, 22, 30))], at(2026, 12, 5, 22, 31));
    expect(late.latest!.nextAt).toBe(at(2026, 12, 5, 23, 18));
    expect(late.latest!.notifyAt).toBeNull();
  });

  it('un cigarrillo a las 00:40 sigue siendo del mismo día (sin pedir Desperté)', () => {
    const logs = [mkLog('a', at(2026, 12, 5, 23, 50)), mkLog('b', at(2026, 12, 6, 0, 40))];
    const v = deriveCycle(profile, [mkDay({ smoked: 2 })], logs, at(2026, 12, 6, 0, 41));
    expect(v.phase).toBe('awake');
    expect(v.latest!.smoked).toBe(2);
  });

  it('ahorro provisional del día abierto; el total solo suma días cerrados', () => {
    const closedDay = mkDay({ dayKey: '2026-12-05', smoked: 15, target: 18 }); // 5 × 50 = 250
    const openDay = mkDay({ dayKey: '2026-12-06', wakeUpAt: at(2026, 12, 6, 7), target: 18 });
    const logs = Array.from({ length: 10 }, (_, i) => mkLog(`l${i}`, at(2026, 12, 6, 7, i * 5)));
    const v = deriveCycle(profile, [closedDay, openDay], logs, at(2026, 12, 6, 12));
    expect(v.totalSavedCents).toBe(250);
    expect(v.latest!.savings).toEqual({ vsTargetCents: 400, vsHabitCents: 500 }); // provisional
  });

  it('Me voy a dormir: durmiendo, ahorro definitivo en el total y vista previa de mañana', () => {
    const day = mkDay({ smoked: 15, target: 18, sleepAt: at(2026, 12, 5, 23, 0) });
    const logs = Array.from({ length: 15 }, (_, i) => mkLog(`l${i}`, at(2026, 12, 5, 8, i * 30)));
    const v = deriveCycle(profile, [day], logs, at(2026, 12, 5, 23, 5));
    expect(v.phase).toBe('sleeping');
    expect(v.latest!.closedBy).toBe('button');
    expect(v.latest!.nextAt).toBeNull();
    expect(v.totalSavedCents).toBe(250);
    expect(v.preview.dateKey).toBe('2026-12-06');
    expect(v.preview.target).toBe(20); // día 2 del plan
    expect(v.planDay).toBe(v.preview.planDay);
  });

  it('cierre inferido: durmiendo sin haber pulsado nada', () => {
    const logs = [mkLog('a', at(2026, 12, 5, 22, 30))];
    const v = deriveCycle(profile, [mkDay({ smoked: 1 })], logs, at(2026, 12, 6, 2, 31));
    expect(v.phase).toBe('sleeping');
    expect(v.latest!.closedBy).toBe('inferred');
    expect(v.latest!.notifyAt).toBeNull();
  });

  it('día nuevo con el anterior sin cerrar: el anterior queda cerrado y su ahorro es definitivo', () => {
    const d1 = mkDay({ smoked: 18, target: 20 }); // 2 × 50 = 100 contra el hábito
    const d2 = mkDay({ dayKey: '2026-12-06', wakeUpAt: at(2026, 12, 6, 7) });
    const v = deriveCycle(profile, [d1, d2], [], at(2026, 12, 6, 7, 5));
    expect(v.phase).toBe('awake');
    expect(v.totalSavedCents).toBe(100);
  });

  it('tope superado: remaining 0 y fallos contados sin los de ajuste', () => {
    const d = mkDay({ smoked: 22, target: 20, overCount: 0, calibratingCount: 2, earlyCount: 1 });
    const v = deriveCycle(profile, [d], Array.from({ length: 22 }, (_, i) => mkLog(`l${i}`, at(2026, 12, 5, 7, i))), at(2026, 12, 5, 20));
    expect(v.latest!.remaining).toBe(0);
    expect(v.latest!.nextAt).toBeNull();
    expect(v.latest!.failures).toBe(1);
  });

  it('día cerrado con 22 y base 20 en la ventana: pregunta pendiente', () => {
    const d = mkDay({ smoked: 22, sleepAt: at(2026, 12, 5, 23) });
    const v = deriveCycle(profile, [d], Array.from({ length: 22 }, (_, i) => mkLog(`l${i}`, at(2026, 12, 5, 7, i))), at(2026, 12, 5, 23, 5));
    expect(v.pendingBase).toEqual({ dayKey: '2026-12-05', smoked: 22, baseline: 20 });
  });
});

describe('vista previa del siguiente día', () => {
  const d = mkDay();
  it('a las 00:50 tras un día que empezó ayer: la fecha prevista es la de hoy', () => {
    expect(previewNextDay(profile, [d], at(2026, 12, 6, 0, 50)).dateKey).toBe('2026-12-06');
  });
  it('a las 23:30 del mismo día: la fecha prevista es la de mañana', () => {
    expect(previewNextDay(profile, [d], at(2026, 12, 5, 23, 30)).dateKey).toBe('2026-12-06');
  });
  it('si pasaron varios días sin abrir la app, es la de hoy', () => {
    expect(previewNextDay(profile, [d], at(2026, 12, 9, 10, 0)).dateKey).toBe('2026-12-09');
  });
  it('mañana con meta 19: la espera es mayor que con meta 20', () => {
    const v = previewNextDay(profile, [mkDay({ dayKey: '2026-12-06' })], at(2026, 12, 7, 1, 0)); // día 3 del plan
    expect(v.dateKey).toBe('2026-12-07');
    expect(v.target).toBe(19);
    expect(v.intervalMin).toBe(51);
  });
});
