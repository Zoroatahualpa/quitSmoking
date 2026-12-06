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
  Timestamp, collection, doc, getFirestore, increment, initializeFirestore,
  onSnapshot, persistentLocalCache, query, serverTimestamp, setDoc, where, writeBatch,
} from 'firebase/firestore';
import type { Firestore, Unsubscribe } from 'firebase/firestore';

import { parseLog, parseProfile } from './parsers';
import type { CigaretteLog, LogStatus, Profile, UserData, WakeUp } from '../types';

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

/**
 * Registros de un día del plan. Se filtra por un solo campo y se ordena aquí,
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

export async function createProfile(
  uid: string,
  data: UserData,
  planStartDate: string,
): Promise<void> {
  const { db } = services();
  await setDoc(doc(db, 'users', uid), {
    ...data,
    planStartDate,
    totalSavings: 0,
    wakeUp: null,
    createdAt: serverTimestamp(),
  });
}

export async function setWakeUp(uid: string, wakeUp: WakeUp): Promise<void> {
  const { db } = services();
  await setDoc(doc(db, 'users', uid), { wakeUp }, { merge: true });
}

/** Guarda el registro y suma su ahorro al total, en una sola operación. */
export async function addLog(
  uid: string,
  log: { timestamp: number; dayKey: string; status: LogStatus; savings: number },
): Promise<void> {
  const { db } = services();
  const batch = writeBatch(db);
  batch.set(doc(collection(db, 'users', uid, 'logs')), {
    timestamp: Timestamp.fromMillis(log.timestamp),
    dayKey: log.dayKey,
    status: log.status,
    savings: log.savings,
  });
  batch.update(doc(db, 'users', uid), { totalSavings: increment(log.savings) });
  await batch.commit();
}

export async function deleteLog(uid: string, logId: string, savings: number): Promise<void> {
  const { db } = services();
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid, 'logs', logId));
  batch.update(doc(db, 'users', uid), { totalSavings: increment(-savings) });
  await batch.commit();
}
