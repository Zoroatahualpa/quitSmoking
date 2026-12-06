// ============================================================
// Estado central de la app. Todo lo que se puede calcular se DERIVA
// de dos cosas guardadas en Firestore: el perfil y los registros del día.
// Así no hay temporizadores guardados que se desincronicen: al cerrar y
// abrir la app (o usarla en otro teléfono) todo se reconstruye igual.
// ============================================================
import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';

import {
  addLog, createProfile, deleteLog, setWakeUp, watchLogs, watchProfile,
} from '../lib/firebase';
import { determineMoment, generateMotivationalMessage } from '../lib/gemini';
import {
  cancelTimerNotification, requestNotificationPermission, scheduleTimerNotification,
} from '../lib/notifications';
import {
  classifyCigarette, dailyTargetFor, dayKeyAt, dayWindow, nextAllowedAt, planDayIndex,
  planProgressPercent, savingsForGap, scheduleOf, totalPlanDays,
} from '../lib/plan';
import type { CigaretteLog, Profile, UserData } from '../types';

export type Phase = 'loading' | 'error' | 'onboarding' | 'ready';

type ProfileState =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'ready'; profile: Profile };

export interface CoachState {
  text: string;
  loading: boolean;
}

const NO_LOGS: CigaretteLog[] = [];
const DEFAULT_ROLLOVER_MIN = scheduleOf({ wakeTime: '07:00', sleepTime: '23:00' }).rolloverMin;
/** Evita registrar dos veces un cigarrillo por un doble toque. */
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

// ── Día del plan (fecha LOCAL) ──────────────────────────────

/** Clave del día actual; se recalcula cada 15 s y al volver a la app. */
function useDayKey(rolloverMin: number): string {
  const [, setTick] = useState(0);
  const rolloverRef = useRef(rolloverMin);
  rolloverRef.current = rolloverMin;

  const key = dayKeyAt(Date.now(), rolloverMin);
  const keyRef = useRef(key);
  keyRef.current = key;

  useEffect(() => {
    const check = () => {
      if (dayKeyAt(Date.now(), rolloverRef.current) !== keyRef.current) setTick(t => t + 1);
    };
    const id = window.setInterval(check, 15_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);

  return key;
}

// ── Hook principal ──────────────────────────────────────────

export function useSmokeFree(user: User) {
  const uid = user.uid;

  const [profileState, setProfileState] = useState<ProfileState>({ kind: 'loading' });
  const [logsState, setLogsState] = useState<{ dayKey: string; logs: CigaretteLog[] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [coach, setCoach] = useState<CoachState | null>(null);

  const lastTapRef = useRef(0);
  const coachRequestRef = useRef(0);

  const profile = profileState.kind === 'ready' ? profileState.profile : null;
  const schedule = profile ? scheduleOf(profile) : null;
  const dayKey = useDayKey(schedule?.rolloverMin ?? DEFAULT_ROLLOVER_MIN);

  // 1) Perfil en vivo
  useEffect(() => {
    setProfileState({ kind: 'loading' });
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

  // 2) Registros del día en vivo (se vuelve a suscribir si cambia el día)
  const hasProfile = profile !== null;
  useEffect(() => {
    if (!hasProfile) return undefined;
    try {
      return watchLogs(
        uid,
        dayKey,
        logs => setLogsState({ dayKey, logs }),
        error => setLoadError(describeLoadError(error)),
      );
    } catch (error) {
      setLoadError(describeLoadError(error));
      return undefined;
    }
  }, [uid, dayKey, hasProfile, attempt]);

  const phase: Phase =
    loadError ? 'error'
    : profileState.kind === 'loading' ? 'loading'
    : profileState.kind === 'missing' ? 'onboarding'
    : logsState === null ? 'loading'
    : 'ready';

  // ── Valores derivados ──
  const logs = logsState && logsState.dayKey === dayKey ? logsState.logs : NO_LOGS;
  const lastLog = logs.length > 0 ? logs[logs.length - 1] : null;

  const target = profile ? dailyTargetFor(profile, profile.planStartDate, dayKey) : 0;
  const planDay = profile ? planDayIndex(profile.planStartDate, dayKey) + 1 : 1;
  const totalDays = profile ? totalPlanDays(profile.monthsToQuit) : 1;
  const progress = profile ? planProgressPercent(profile.planStartDate, dayKey, profile.monthsToQuit) : 0;

  const wakeAt = profile?.wakeUp && profile.wakeUp.dayKey === dayKey ? profile.wakeUp.at : null;
  const isAwake = wakeAt !== null;

  const nextAt =
    profile && schedule && lastLog
      ? nextAllowedAt({
          lastLogAt: lastLog.timestamp,
          smokedToday: logs.length,
          target,
          sleepAt: dayWindow(dayKey, schedule).sleepAt,
          activeMin: schedule.activeMin,
        })
      : null;

  const todaySavings = logs.reduce((sum, l) => sum + l.savings, 0);

  // Aviso del sistema cuando termine la espera (también con la app cerrada)
  useEffect(() => {
    if (phase !== 'ready') return;
    if (nextAt !== null && nextAt > Date.now() + 1500) {
      void scheduleTimerNotification(nextAt, 'Terminó tu espera. Ya puedes fumar tu siguiente cigarrillo.');
    } else {
      void cancelTimerNotification();
    }
  }, [phase, nextAt]);

  // El aviso de error desaparece solo
  useEffect(() => {
    if (!notice) return undefined;
    const id = window.setTimeout(() => setNotice(null), 8000);
    return () => window.clearTimeout(id);
  }, [notice]);

  // ── Acciones ──

  /** Nunca lanza: si falla, muestra un aviso. */
  const saveProfile = async (data: UserData): Promise<void> => {
    const planStartDate = dayKeyAt(Date.now(), scheduleOf(data).rolloverMin);
    try {
      await createProfile(uid, data, planStartDate);
    } catch (error) {
      setNotice(describeWriteError(error, 'No se pudo guardar tu plan'));
    }
  };

  const wakeUp = () => {
    if (!profile || isAwake) return;
    void requestNotificationPermission();
    setWakeUp(uid, { dayKey, at: Date.now() }).catch(error =>
      setNotice(describeWriteError(error, 'No se pudo guardar la hora de despertar')),
    );
  };

  const smoke = () => {
    if (!profile || wakeAt === null) return;
    const now = Date.now();
    if (now - lastTapRef.current < TAP_LOCK_MS) return;
    lastTapRef.current = now;

    const status = classifyCigarette({ smokedBefore: logs.length, target, now, nextAllowed: nextAt });
    const reference = lastLog ? lastLog.timestamp : wakeAt;
    const savings = savingsForGap(profile, Math.max(0, (now - reference) / 60_000));

    addLog(uid, { timestamp: now, dayKey, status, savings }).catch(error =>
      setNotice(describeWriteError(error, 'No se pudo guardar el registro')),
    );

    const requestId = ++coachRequestRef.current;
    setCoach({ text: '', loading: true });
    generateMotivationalMessage({
      userName: profile.name,
      daysInPlan: planDay,
      cigarettesToday: logs.length + 1,
      dailyTarget: target,
      totalSavings: profile.totalSavings + savings,
      progressPercent: progress,
      moment: determineMoment(status),
    })
      .then(text => {
        if (coachRequestRef.current === requestId) setCoach({ text, loading: false });
      })
      .catch(() => {
        if (coachRequestRef.current === requestId) setCoach(null);
      });
  };

  const undoLast = () => {
    if (!lastLog) return;
    coachRequestRef.current++;
    setCoach(null);
    deleteLog(uid, lastLog.id, lastLog.savings).catch(error =>
      setNotice(describeWriteError(error, 'No se pudo borrar el registro')),
    );
  };

  return {
    phase,
    loadError,
    retry: () => setAttempt(a => a + 1),
    profile,
    logs,
    target,
    planDay,
    totalDays,
    isAwake,
    wakeAt,
    nextAt,
    todaySavings,
    totalSavings: profile?.totalSavings ?? 0,
    coach,
    notice,
    dismissNotice: () => setNotice(null),
    saveProfile,
    wakeUp,
    smoke,
    undoLast,
  };
}
