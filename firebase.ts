// src/lib/firebase.ts
// ============================================================
// CONFIGURACIÓN DE FIREBASE
//
// Pasos para obtener estos valores:
// 1. Ir a https://console.firebase.google.com
// 2. Crear un proyecto (plan Spark = GRATIS)
// 3. Ir a Configuración del Proyecto > Tus apps > Web
// 4. Registrar una app web y copiar el firebaseConfig
// 5. Habilitar Authentication > Email/Password
// 6. Habilitar Firestore Database (modo producción)
// ============================================================

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  Timestamp,
  serverTimestamp,
} from 'firebase/firestore';

// ⚠️  REEMPLAZA ESTOS VALORES con los de tu proyecto Firebase
// Crear variables de entorno en .env:
//   VITE_FIREBASE_API_KEY=tu_api_key
//   VITE_FIREBASE_AUTH_DOMAIN=tu_proyecto.firebaseapp.com
//   etc.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

// Exportamos los servicios que usaremos en toda la app
export const auth = getAuth(app);
export const db = getFirestore(app);

// ============================================================
// TIPOS DE DATOS EN FIRESTORE
//
// Estructura de la base de datos:
//
// /users/{uid}
//   name: string
//   cigarettesPerDay: number
//   packPrice: number
//   cigarettesPerPack: number
//   sleepTime: string
//   wakeTime: string
//   monthsToQuit: number
//   planStartDate: string
//   createdAt: Timestamp
//
// /users/{uid}/logs/{logId}
//   timestamp: Timestamp
//   status: 'controlled' | 'early' | 'first'
//   savings: number
//   date: string  <- "YYYY-MM-DD" para filtrar por día
// ============================================================

export interface FirestoreUserData {
  name: string;
  cigarettesPerDay: number;
  packPrice: number;
  cigarettesPerPack: number;
  sleepTime: string;
  wakeTime: string;
  monthsToQuit: number;
  planStartDate: string;
  createdAt?: ReturnType<typeof serverTimestamp>;
}

export interface FirestoreLog {
  timestamp: Timestamp;
  status: 'controlled' | 'early' | 'first';
  savings: number;
  date: string;
}

// ============================================================
// AUTH HELPERS
// ============================================================

/** Registra un nuevo usuario con email y contraseña */
export async function registerUser(email: string, password: string) {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  return credential.user;
}

/** Inicia sesión con email y contraseña */
export async function loginUser(email: string, password: string) {
  const credential = await signInWithEmailAndPassword(auth, email, password);
  return credential.user;
}

/** Cierra la sesión del usuario actual */
export async function logoutUser() {
  await signOut(auth);
}

/** Observa cambios en el estado de autenticación */
export function subscribeToAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

// ============================================================
// FIRESTORE HELPERS — USUARIO
// ============================================================

/** Guarda o actualiza los datos del usuario en Firestore */
export async function saveUserData(uid: string, data: FirestoreUserData) {
  const userRef = doc(db, 'users', uid);
  await setDoc(userRef, {
    ...data,
    createdAt: serverTimestamp(),
  }, { merge: true }); // merge: true evita sobreescribir campos existentes
}

/** Lee los datos del usuario desde Firestore */
export async function loadUserData(uid: string): Promise<FirestoreUserData | null> {
  const userRef = doc(db, 'users', uid);
  const snap = await getDoc(userRef);
  if (!snap.exists()) return null;
  return snap.data() as FirestoreUserData;
}

/** Actualiza campos específicos del usuario */
export async function updateUserData(uid: string, updates: Partial<FirestoreUserData>) {
  const userRef = doc(db, 'users', uid);
  await updateDoc(userRef, updates as Record<string, unknown>);
}

// ============================================================
// FIRESTORE HELPERS — LOGS
// ============================================================

/** Guarda un nuevo log de cigarrillo en la subcolección del usuario */
export async function saveCigaretteLog(
  uid: string,
  log: { status: 'controlled' | 'early' | 'first'; savings: number }
) {
  const today = new Date().toISOString().split('T')[0];
  const logsRef = collection(db, 'users', uid, 'logs');
  const docRef = await addDoc(logsRef, {
    timestamp: serverTimestamp(),
    status: log.status,
    savings: log.savings,
    date: today,
  });
  return docRef.id;
}

/** Carga todos los logs de un día específico (formato "YYYY-MM-DD") */
export async function loadLogsForDate(uid: string, date: string): Promise<FirestoreLog[]> {
  const logsRef = collection(db, 'users', uid, 'logs');
  const q = query(
    logsRef,
    where('date', '==', date),
    orderBy('timestamp', 'asc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as FirestoreLog));
}

/** Calcula el total ahorrado acumulado de todos los logs del usuario */
export async function calculateTotalSavings(uid: string): Promise<number> {
  const logsRef = collection(db, 'users', uid, 'logs');
  const q = query(logsRef, where('savings', '>', 0));
  const snap = await getDocs(q);
  return snap.docs.reduce((acc, d) => acc + (d.data().savings as number), 0);
}
