// src/lib/firebase.ts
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

const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db   = getFirestore(app);

// ── Tipos ──────────────────────────────────────────────────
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
  id?: string;
  timestamp: Timestamp;
  status: 'controlled' | 'early' | 'first';
  savings: number;
  date: string;
}

// ── Auth helpers ───────────────────────────────────────────
export async function registerUser(email: string, password: string) {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  return credential.user;
}

export async function loginUser(email: string, password: string) {
  const credential = await signInWithEmailAndPassword(auth, email, password);
  return credential.user;
}

export async function logoutUser() {
  await signOut(auth);
}

export function subscribeToAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

// ── Firestore: usuario ─────────────────────────────────────
export async function saveUserData(uid: string, data: FirestoreUserData) {
  const userRef = doc(db, 'users', uid);
  await setDoc(userRef, { ...data, createdAt: serverTimestamp() }, { merge: true });
}

export async function loadUserData(uid: string): Promise<FirestoreUserData | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return snap.data() as FirestoreUserData;
}

export async function updateUserData(uid: string, updates: Partial<FirestoreUserData>) {
  await updateDoc(doc(db, 'users', uid), updates as Record<string, unknown>);
}

// ── Firestore: logs ────────────────────────────────────────
export async function saveCigaretteLog(
  uid: string,
  log: { status: 'controlled' | 'early' | 'first'; savings: number },
) {
  const today = new Date().toISOString().split('T')[0];
  const logsRef = collection(db, 'users', uid, 'logs');
  const docRef = await addDoc(logsRef, {
    timestamp: serverTimestamp(),
    status:    log.status,
    savings:   log.savings,
    date:      today,
  });
  return docRef.id;
}

export async function loadLogsForDate(uid: string, date: string): Promise<FirestoreLog[]> {
  const logsRef = collection(db, 'users', uid, 'logs');
  const q = query(logsRef, where('date', '==', date), orderBy('timestamp', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as FirestoreLog));
}

export async function calculateTotalSavings(uid: string): Promise<number> {
  const logsRef = collection(db, 'users', uid, 'logs');
  const q = query(logsRef, where('savings', '>', 0));
  const snap = await getDocs(q);
  return snap.docs.reduce((acc, d) => acc + (d.data().savings as number), 0);
}
