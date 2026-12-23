// ============================================================
// Conexión con Firebase (Auth + Firestore) usando el SDK WEB.
// Por eso NO hace falta google-services.json en la app Android:
// toda la configuración sale de las variables VITE_FIREBASE_* del .env.
// ============================================================
import { getApp, getApps, initializeApp } from 'firebase/app';
import type { FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence, createUserWithEmailAndPassword, getAuth,
  indexedDBLocalPersistence, initializeAuth, onAuthStateChanged,
  signInWithEmailAndPassword, signOut,
} from 'firebase/auth';
import type { Auth, User } from 'firebase/auth';
import {
  Timestamp, collection, deleteField, doc, getFirestore, increment, initializeFirestore,
  onSnapshot, persistentLocalCache, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import type { Firestore, Unsubscribe } from 'firebase/firestore';

import { parseDay, parseLog, parseProfile } from './parsers';
import type { CigaretteLog, DaySummary, LogStatus, Profile, UserData } from '../types';

// ── Configuración ────────────────────────────────────────────

const env = import.meta.env;

const REQUIRED_VARS: Record<string, string | undefined> = {
  VITE_FIREBASE_API_KEY: env.VITE_FIREBASE_API_KEY,
  VITE_FIREBASE_AUTH_DOMAIN: env.VITE_FIREBASE_AUTH_DOMAIN,
  VITE_FIREBASE_PROJECT_ID: env.VITE_FIREBASE_PROJECT_ID,
  VITE_FIREBASE_APP_ID: env.VITE_FIREBASE_APP_ID,
};

/** Un valor vacío o copiado tal cual de .env.example cuenta como "no configurado". */
const isFilled = (v: string | undefined): boolean =>
  !!v && v.trim() !== '' && !v.includes('...') && !v.includes('tu-proyecto');

export const missingFirebaseVars: string[] = Object.entries(REQUIRED_VARS)
  .filter(([, value]) => !isFilled(value))
  .map(([name]) => name);

export const firebaseConfigured = missingFirebaseVars.length === 0;

interface Services {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let cached: Services | null = null;

function services(): Services {
  if (cached) return cached;
  if (!firebaseConfigured) {
    throw new Error(`Firebase no está configurado (faltan: ${missingFirebaseVars.join(', ')}).`);
  }

  const app = getApps().length
    ? getApp()
    : initializeApp({
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        appId: env.VITE_FIREBASE_APP_ID,
        storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      });

  // initializeAuth (en vez de getAuth) evita cargar el flujo de popups/redirect,
  // que no funciona dentro del WebView de Android y no se usa con email + contraseña.
  let auth: Auth;
  try {
    auth = initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    });
  } catch {
    auth = getAuth(app); // ya estaba inicializado (recarga en caliente)
  }

  // Caché local: la app abre al instante y guarda registros sin internet
  // (se sincronizan solos al volver la conexión).
  let db: Firestore;
  try {
    db = initializeFirestore(app, { localCache: persistentLocalCache() });
  } catch {
    db = getFirestore(app);
  }

  cached = { app, auth, db };
  return cached;
}

// ── Autenticación ────────────────────────────────────────────

export function subscribeToAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(services().auth, callback);
}

export async function registerUser(email: string, password: string): Promise<void> {
  await createUserWithEmailAndPassword(services().auth, email, password);
}

export async function loginUser(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(services().auth, email, password);
}

export async function logoutUser(): Promise<void> {
  await signOut(services().auth);
}

// ── Firestore: lectura en vivo ───────────────────────────────

export type ProfileEvent =
  /** Aún no sabemos (sin conexión y sin datos guardados en el teléfono). */
  | { kind: 'pending' }
  /** El servidor confirma que esta persona no tiene perfil: toca el onboarding. */
  | { kind: 'missing' }
  | { kind: 'ready'; profile: Profile };

export function watchProfile(
  uid: string,
  onEvent: (event: ProfileEvent) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const { db } = services();
  return onSnapshot(
    doc(db, 'users', uid),
    snap => {
      if (!snap.exists()) {
        // Sin conexión, "no existe" solo significa "no está en la caché".
        onEvent(snap.metadata.fromCache ? { kind: 'pending' } : { kind: 'missing' });
        return;
      }
      const profile = parseProfile(snap.data());
      onEvent(profile ? { kind: 'ready', profile } : { kind: 'missing' });
    },
    onError,
  );
}

/** Todos los días de la persona, del más antiguo al más reciente (por hora de Desperté). */
export function watchDays(
  uid: string,
  onDays: (days: DaySummary[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const { db } = services();
  return onSnapshot(
    collection(db, 'users', uid, 'days'),
    snap => {
      const days = snap.docs
        .map(d => parseDay(d.id, d.data()))
        .filter((d): d is DaySummary => d !== null)
        .sort((a, b) => a.wakeUpAt - b.wakeUpAt || a.dayKey.localeCompare(b.dayKey));
      onDays(days);
    },
    onError,
  );
}

/**
 * Registros de un día. Se filtra por un solo campo y se ordena aquí,
 * así Firestore no pide crear ningún índice compuesto.
 */
export function watchLogs(
  uid: string,
  dayKey: string,
  onLogs: (logs: CigaretteLog[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const { db } = services();
  const q = query(collection(db, 'users', uid, 'logs'), where('dayKey', '==', dayKey));
  return onSnapshot(
    q,
    snap => {
      const logs = snap.docs
        .map(d => parseLog(d.id, d.data()))
        .filter((l): l is CigaretteLog => l !== null)
        .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
      onLogs(logs);
    },
    onError,
  );
}

// ── Firestore: escritura ─────────────────────────────────────

export interface NewLog {
  timestamp: number;
  status: LogStatus;
  calibrating: boolean;
}

/** Cuánto suma (o resta) un registro a los contadores del resumen del día. */
function counterDeltas(log: Pick<NewLog, 'status' | 'calibrating'>, sign: 1 | -1) {
  return {
    smoked: increment(sign),
    ...(log.status === 'early' ? { earlyCount: increment(sign) } : {}),
    ...(log.status === 'over' && !log.calibrating ? { overCount: increment(sign) } : {}),
    ...(log.status === 'over' && log.calibrating ? { calibratingCount: increment(sign) } : {}),
  };
}

/** Lo que se guarda de un día (la clave va en el id del documento). */
function dayData(day: DaySummary) {
  const { dayKey: _dayKey, wakeUpAt, ...rest } = day;
  return { ...rest, wakeUpAt: Timestamp.fromMillis(wakeUpAt) };
}

function logData(dayKey: string, log: NewLog) {
  return {
    timestamp: Timestamp.fromMillis(log.timestamp),
    dayKey,
    status: log.status,
    calibrating: log.calibrating,
  };
}

export async function createProfile(
  uid: string,
  data: UserData,
  planStartDate: string,
): Promise<void> {
  const { db } = services();
  await setDoc(doc(db, 'users', uid), { ...data, planStartDate, createdAt: serverTimestamp() });
}

/**
 * "Desperté": abre un día nuevo con todos sus valores congelados.
 * Si viene un primer cigarrillo (el caso "¿Te acabas de despertar? Sí"), se guarda en el mismo paso:
 * en ese caso `day` ya trae los contadores sumados.
 */
export async function startDay(uid: string, day: DaySummary, firstLog?: NewLog): Promise<void> {
  const { db } = services();
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid, 'days', day.dayKey), dayData(day));
  if (firstLog) batch.set(doc(collection(db, 'users', uid, 'logs')), logData(day.dayKey, firstLog));
  await batch.commit();
}

/** "Me voy a dormir". */
export async function closeDay(uid: string, dayKey: string, sleepAt: number): Promise<void> {
  const { db } = services();
  await updateDoc(doc(db, 'users', uid, 'days', dayKey), { sleepAt: Timestamp.fromMillis(sleepAt) });
}

/**
 * Guarda un registro y actualiza los contadores del día en el mismo paso.
 * `reopen` borra el "Me voy a dormir" (la persona dijo que seguía despierta).
 */
export async function addLog(
  uid: string,
  dayKey: string,
  log: NewLog,
  opts: { reopen?: boolean } = {},
): Promise<void> {
  const { db } = services();
  const batch = writeBatch(db);
  batch.set(doc(collection(db, 'users', uid, 'logs')), logData(dayKey, log));
  batch.update(doc(db, 'users', uid, 'days', dayKey), {
    ...counterDeltas(log, 1),
    ...(opts.reopen ? { sleepAt: deleteField() } : {}),
  });
  await batch.commit();
}

/** "Deshacer último": borra el registro y revierte los contadores del día. */
export async function deleteLog(uid: string, dayKey: string, log: CigaretteLog): Promise<void> {
  const { db } = services();
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid, 'logs', log.id));
  batch.update(doc(db, 'users', uid, 'days', dayKey), counterDeltas(log, -1));
  await batch.commit();
}

/** Respuesta a "¿Tomamos X como tu punto de partida?". */
export async function answerBase(
  uid: string,
  dayKey: string,
  accepted: boolean,
  base: number,
): Promise<void> {
  const { db } = services();
  await updateDoc(
    doc(db, 'users', uid, 'days', dayKey),
    accepted ? { confirmedBase: base } : { baseDeclined: true },
  );
}

/**
 * Cambia el plazo y/o el día del plan (la fecha de inicio). Si hay un día abierto, su tope y su espera
 * se recalculan en el mismo paso; los días ya cerrados no se tocan (conservan su instantánea).
 */
export async function updatePlan(
  uid: string,
  plan: { monthsToQuit: number; planStartDate: string },
  openDay?: { dayKey: string; target: number; intervalMin: number },
): Promise<void> {
  const { db } = services();
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), { monthsToQuit: plan.monthsToQuit, planStartDate: plan.planStartDate });
  if (openDay) {
    batch.update(doc(db, 'users', uid, 'days', openDay.dayKey), {
      target: openDay.target,
      intervalMin: openDay.intervalMin,
    });
  }
  await batch.commit();
}
