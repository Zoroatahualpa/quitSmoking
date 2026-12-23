// ============================================================
// Estado central de la app (v1.2). Todo lo que se puede calcular se DERIVA de tres cosas
// guardadas en Firestore: el perfil, los resúmenes de día y los registros del día más reciente
// (ver src/lib/cycle.ts). No se guarda ningún temporizador: la cuenta atrás, el sueño inferido
// y los ahorros se reconstruyen igual al reabrir la app o usarla en otro teléfono.
// ============================================================
import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';

import {
  addLog, answerBase as saveBaseAnswer, closeDay, createProfile, deleteLog, startDay, updatePlan,
  watchDays, watchLogs, watchProfile,
} from '../lib/firebase';
import type { NewLog } from '../lib/firebase';
import { buildNewDay, countLog, deriveCycle, planCigarette } from '../lib/cycle';
import type { CycleView } from '../lib/cycle';
import { determineMoment, generateMotivationalMessage, getFallbackMessage } from '../lib/gemini';
import type { CoachMoment, MotivationContext } from '../lib/gemini';
import {
  cancelTimerNotification, requestNotificationPermission, scheduleTimerNotification,
} from '../lib/notifications';
import {
  COACH_MIN_GAP_MS, dailyTargetFor, intervalMinFor, localDateKey, planDayIndex, planProgressPercent,
  planStartForDay,
} from '../lib/plan';
import { useNow } from './useNow';
import type { CigaretteLog, DaySummary, Profile, UserData } from '../types';

export type Phase = 'loading' | 'error' | 'onboarding' | 'ready';

type ProfileState =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'ready'; profile: Profile };

export interface CoachState {
  text: string;
  loading: boolean;
  kind: CoachMoment;
}

/** Cómo se va a registrar el cigarrillo: en el día abierto, reabriendo el cerrado, o en un día nuevo. */
type RegisterMode = 'same' | 'reopen' | 'newDay';

export interface PauseState {
  openedAt: number;
  mode: RegisterMode;
}

const NO_LOGS: CigaretteLog[] = [];
/** Evita registrar dos veces un cigarrillo (o un Desperté) por un doble toque. */
const TAP_LOCK_MS = 2000;

// ── Mensajes de error comprensibles ─────────────────────────

function errorCode(error: unknown): string {
  return (error as { code?: string })?.code ?? '';
}

function describeLoadError(error: unknown): string {
  switch (errorCode(error)) {
    case 'permission-denied':
      return 'Firestore no permite leer tus datos. Publica las reglas de firestore.rules en Firebase (Firestore → Reglas) y vuelve a intentar.';
    case 'unavailable':
      return 'No hay conexión con Firebase. Revisa tu internet y vuelve a intentar.';
    default:
      return `No se pudieron cargar tus datos${errorCode(error) ? ` (${errorCode(error)})` : ''}.`;
  }
}

function describeWriteError(error: unknown, what: string): string {
  return errorCode(error) === 'permission-denied'
    ? `${what}: Firestore rechazó el cambio. Revisa que las reglas estén publicadas.`
    : `${what}. Se volverá a intentar al recuperar la conexión.`;
}

// ── Hook principal ──────────────────────────────────────────

export function useSmokeFree(user: User) {
  const uid = user.uid;

  const [profileState, setProfileState] = useState<ProfileState>({ kind: 'loading' });
  const [days, setDays] = useState<DaySummary[] | null>(null);
  const [logsState, setLogsState] = useState<{ dayKey: string; logs: CigaretteLog[] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [coach, setCoach] = useState<CoachState | null>(null);
  const [pause, setPause] = useState<PauseState | null>(null);
  const [wakeQuestion, setWakeQuestion] = useState(false);

  const lastTapRef = useRef(0);
  const coachRequestRef = useRef(0);
  const lastCoachAtRef = useRef(0);
  /** Una vez cargada la app no se vuelve a la pantalla de carga (p. ej. al abrir el primer día). */
  const loadedRef = useRef(false);

  // Se refresca cada 30 s: basta para detectar el sueño inferido. La cuenta atrás tiene su propio reloj.
  const now = useNow(30_000);

  const profile = profileState.kind === 'ready' ? profileState.profile : null;
  const latestDayKey = days && days.length > 0 ? days[days.length - 1].dayKey : null;

  // 1) Perfil en vivo
  useEffect(() => {
    loadedRef.current = false;
    setProfileState({ kind: 'loading' });
    setDays(null);
    setLogsState(null);
    setLoadError(null);
    try {
      return watchProfile(
        uid,
        event => {
          if (event.kind === 'ready') setProfileState({ kind: 'ready', profile: event.profile });
          else if (event.kind === 'missing') setProfileState({ kind: 'missing' });
          // 'pending': seguimos esperando a que haya conexión
        },
        error => setLoadError(describeLoadError(error)),
      );
    } catch (error) {
      setLoadError(describeLoadError(error));
      return undefined;
    }
  }, [uid, attempt]);

  // 2) Días en vivo (se necesitan todos: total ahorrado, sueño estimado y base ajustada)
  const hasProfile = profile !== null;
  useEffect(() => {
    if (!hasProfile) return undefined;
    try {
      return watchDays(uid, setDays, error => setLoadError(describeLoadError(error)));
    } catch (error) {
      setLoadError(describeLoadError(error));
      return undefined;
    }
  }, [uid, hasProfile, attempt]);

  // 3) Registros del día más reciente (se vuelve a suscribir al abrir un día nuevo)
  useEffect(() => {
    if (!hasProfile || latestDayKey === null) return undefined;
    try {
      return watchLogs(
        uid,
        latestDayKey,
        logs => setLogsState({ dayKey: latestDayKey, logs }),
        error => setLoadError(describeLoadError(error)),
      );
    } catch (error) {
      setLoadError(describeLoadError(error));
      return undefined;
    }
  }, [uid, hasProfile, latestDayKey, attempt]);

  const phase: Phase =
    loadError ? 'error'
    : profileState.kind === 'loading' ? 'loading'
    : profileState.kind === 'missing' ? 'onboarding'
    : days === null ? 'loading'
    : latestDayKey !== null && logsState === null && !loadedRef.current ? 'loading'
    : 'ready';

  useEffect(() => {
    if (phase === 'ready') loadedRef.current = true;
  }, [phase]);

  // ── Valores derivados ──
  const logs = logsState && logsState.dayKey === latestDayKey ? logsState.logs : NO_LOGS;
  const cycle: CycleView | null =
    phase === 'ready' && profile && days ? deriveCycle(profile, days, logs, now) : null;
  const lastLog = logs.length > 0 ? logs[logs.length - 1] : null;

  // Aviso del sistema cuando termine la espera (también con la app cerrada)
  const notifyAt = cycle?.latest?.notifyAt ?? null;
  useEffect(() => {
    if (phase !== 'ready') return;
    if (notifyAt !== null) {
      void scheduleTimerNotification(notifyAt, 'Terminó tu espera. Ya puedes fumar tu siguiente cigarrillo.');
    } else {
      void cancelTimerNotification();
    }
  }, [phase, notifyAt]);

  // El aviso de error desaparece solo
  useEffect(() => {
    if (!notice) return undefined;
    const id = window.setTimeout(() => setNotice(null), 8000);
    return () => window.clearTimeout(id);
  }, [notice]);

  // ── Coach ──

  /**
   * Pide un mensaje al Coach. Los mensajes por cigarrillos de más (over y ajuste de hábito) respetan
   * un mínimo de 15 min entre sí: dentro de ese lapso se usa el mensaje local, sin llamar a Gemini.
   */
  const requestCoach = (ctx: Omit<MotivationContext, 'userName'>) => {
    if (!profile) return;
    const full: MotivationContext = { ...ctx, userName: profile.name };
    const requestId = ++coachRequestRef.current;
    const throttled = ctx.moment === 'over' || ctx.moment === 'calibrating';
    const nowMs = Date.now();

    if (throttled && nowMs - lastCoachAtRef.current < COACH_MIN_GAP_MS) {
      setCoach({ text: getFallbackMessage(full), loading: false, kind: ctx.moment });
      return;
    }
    if (throttled) lastCoachAtRef.current = nowMs;

    setCoach({ text: '', loading: true, kind: ctx.moment });
    generateMotivationalMessage(full)
      .then(text => {
        if (coachRequestRef.current === requestId) setCoach({ text, loading: false, kind: ctx.moment });
      })
      .catch(() => {
        if (coachRequestRef.current === requestId) setCoach(null);
      });
  };

  // ── Acciones ──

  /** Nunca lanza: si falla, muestra un aviso. */
  const saveProfile = async (data: UserData): Promise<void> => {
    try {
      await createProfile(uid, data, localDateKey(Date.now()));
    } catch (error) {
      setNotice(describeWriteError(error, 'No se pudo guardar tu plan'));
    }
  };

  /**
   * Edita el plan: plazo (en meses) y día del plan en el que estás (1 = el primero).
   * Con un día abierto, su tope y su espera cambian desde ahora; con el día cerrado, rige desde el próximo Desperté.
   * Nunca lanza: si falla, muestra un aviso.
   */
  const savePlan = async (monthsToQuit: number, planDay: number): Promise<void> => {
    if (!profile || !cycle) return;
    const open = cycle.phase === 'awake' ? cycle.latest : null;
    const refDayKey = open ? open.day.dayKey : cycle.preview.dateKey;
    const planStartDate = planStartForDay(refDayKey, planDay);
    let openDay: { dayKey: string; target: number; intervalMin: number } | undefined;
    if (open) {
      const target = dailyTargetFor(
        { cigarettesPerDay: open.day.baseline, monthsToQuit },
        planStartDate,
        open.day.dayKey,
      );
      openDay = { dayKey: open.day.dayKey, target, intervalMin: intervalMinFor(open.day.awakeMin, target) };
    }
    try {
      await updatePlan(uid, { monthsToQuit, planStartDate }, openDay);
    } catch (error) {
      setNotice(describeWriteError(error, 'No se pudo guardar el plan'));
    }
  };

  /** "Desperté": abre un día nuevo (cierra el anterior si seguía abierto). */
  const wakeUp = () => {
    if (!profile || !days) return;
    const nowMs = Date.now();
    if (nowMs - lastTapRef.current < TAP_LOCK_MS) return;
    lastTapRef.current = nowMs;
    void requestNotificationPermission();
    setCoach(null);
    startDay(uid, buildNewDay(profile, days, nowMs)).catch(error =>
      setNotice(describeWriteError(error, 'No se pudo guardar el Desperté')),
    );
  };

  /** "Me voy a dormir": cierra el día, cancela el aviso y pide el mensaje de cierre al Coach. */
  const goToSleep = () => {
    if (!profile || !cycle || cycle.phase !== 'awake' || !cycle.latest) return;
    const l = cycle.latest;
    closeDay(uid, l.day.dayKey, Date.now()).catch(error =>
      setNotice(describeWriteError(error, 'No se pudo guardar el cierre del día')),
    );
    void cancelTimerNotification();
    requestCoach({
      moment: 'daySummary',
      daysInPlan: cycle.planDay,
      progressPercent: cycle.progress,
      cigarettesToday: l.smoked,
      dailyTarget: l.day.target,
      intervalMin: l.day.intervalMin,
      totalSavedCents: cycle.totalSavedCents + l.savings.vsHabitCents,
      savedVsTargetCents: l.savings.vsTargetCents,
      savedVsHabitCents: l.savings.vsHabitCents,
      failures: l.failures,
      nextTarget: cycle.preview.target,
      nextIntervalMin: cycle.preview.intervalMin,
    });
  };

  /** El día, el orden y los registros sobre los que se registraría el cigarrillo. */
  const contextFor = (mode: RegisterMode, nowMs: number) => {
    if (!profile || !days || !cycle) return null;
    if (mode === 'newDay') {
      return { day: buildNewDay(profile, days, nowMs), ordinal: days.length + 1, dayLogs: NO_LOGS };
    }
    if (!cycle.latest) return null;
    return { day: cycle.latest.day, ordinal: cycle.latest.ordinal, dayLogs: logs };
  };

  /** Guarda el cigarrillo y pide el mensaje del Coach que corresponda. */
  const register = (mode: RegisterMode) => {
    if (!profile || !days || !cycle) return;
    const nowMs = Date.now();
    if (nowMs - lastTapRef.current < TAP_LOCK_MS) return;
    const ctx = contextFor(mode, nowMs);
    if (!ctx) return;
    lastTapRef.current = nowMs;

    const plan = planCigarette({ day: ctx.day, ordinal: ctx.ordinal, logs: ctx.dayLogs, now: nowMs });
    const newLog: NewLog = { timestamp: nowMs, status: plan.status, calibrating: plan.calibrating };

    const write =
      mode === 'newDay'
        ? startDay(uid, countLog(ctx.day, newLog), newLog)
        : addLog(uid, ctx.day.dayKey, newLog, { reopen: mode === 'reopen' && ctx.day.sleepAt !== null });
    write.catch(error => setNotice(describeWriteError(error, 'No se pudo guardar el registro')));

    setPause(null);
    setWakeQuestion(false);

    const smokedNow = plan.smokedBefore + 1;
    const moment = determineMoment(plan.status, plan.calibrating, new Date(nowMs));
    const dayIndex = planDayIndex(profile.planStartDate, ctx.day.dayKey);
    // El mensaje de "over" ya se pidió al abrir la pausa: se conserva el mismo.
    if (moment === 'over') return;
    requestCoach({
      moment,
      daysInPlan: dayIndex + 1,
      progressPercent: planProgressPercent(profile.planStartDate, ctx.day.dayKey, profile.monthsToQuit),
      cigarettesToday: smokedNow,
      dailyTarget: ctx.day.target,
      intervalMin: ctx.day.intervalMin,
      totalSavedCents: cycle.totalSavedCents,
      newBase: Math.max(ctx.day.baseline, smokedNow),
    });
  };

  /** Entrada del botón de registrar: decide si hay pausa, pregunta o registro directo. */
  const attempt_ = (mode: RegisterMode) => {
    if (!profile || !days || !cycle) return;
    const nowMs = Date.now();
    const ctx = contextFor(mode, nowMs);
    if (!ctx) return;
    const plan = planCigarette({ day: ctx.day, ordinal: ctx.ordinal, logs: ctx.dayLogs, now: nowMs });

    if (plan.needsPause) {
      // Pausa de 60 s con el mensaje firme del Coach. El registro nunca se bloquea.
      setWakeQuestion(false);
      setPause({ openedAt: nowMs, mode });
      requestCoach({
        moment: 'over',
        daysInPlan: planDayIndex(profile.planStartDate, ctx.day.dayKey) + 1,
        progressPercent: planProgressPercent(profile.planStartDate, ctx.day.dayKey, profile.monthsToQuit),
        cigarettesToday: plan.smokedBefore + 1,
        dailyTarget: ctx.day.target,
        intervalMin: ctx.day.intervalMin,
        totalSavedCents: cycle.totalSavedCents,
        overBy: plan.smokedBefore + 1 - ctx.day.target,
      });
      return;
    }
    register(mode);
  };

  /** Botón de registrar un cigarrillo. Con el día cerrado primero se pregunta si se acaba de despertar. */
  const smoke = () => {
    if (!cycle) return;
    if (cycle.phase === 'awake') attempt_('same');
    else if (!cycle.latest) attempt_('newDay');
    else setWakeQuestion(true);
  };

  /** "¿Te acabas de despertar?": sí abre un día nuevo; no reabre el día que parecía cerrado. */
  const answerWake = (justWokeUp: boolean) => {
    setWakeQuestion(false);
    attempt_(justWokeUp ? 'newDay' : 'reopen');
  };

  const cancelPause = () => {
    setPause(null);
    coachRequestRef.current++;
    setCoach(null);
  };

  /** "Deshacer último": solo con el día abierto. */
  const undoLast = () => {
    if (!cycle || cycle.phase !== 'awake' || !cycle.latest || !lastLog) return;
    coachRequestRef.current++;
    setCoach(null);
    deleteLog(uid, cycle.latest.day.dayKey, lastLog).catch(error =>
      setNotice(describeWriteError(error, 'No se pudo borrar el registro')),
    );
  };

  /** Respuesta a "¿Tomamos X como tu punto de partida?". */
  const answerBase = (accepted: boolean) => {
    const pending = cycle?.pendingBase;
    if (!pending) return;
    saveBaseAnswer(uid, pending.dayKey, accepted, pending.smoked).catch(error =>
      setNotice(describeWriteError(error, 'No se pudo guardar tu respuesta')),
    );
  };

  return {
    phase,
    loadError,
    retry: () => setAttempt(a => a + 1),
    profile,
    cycle,
    logs,
    coach,
    notice,
    dismissNotice: () => setNotice(null),
    pause,
    wakeQuestion,
    dismissWakeQuestion: () => setWakeQuestion(false),
    saveProfile,
    savePlan,
    wakeUp,
    goToSleep,
    smoke,
    confirmSmoke: () => pause && register(pause.mode),
    cancelPause,
    answerWake,
    undoLast,
    answerBase,
  };
}
