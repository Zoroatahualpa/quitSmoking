// src/hooks/useSmokeFree.ts
// ============================================================
// HOOK PRINCIPAL DE LA APP
//
// Centraliza toda la lógica de negocio:
//   - Estado local sincronizado con Firestore
//   - Cálculo de intervalos y metas diarias
//   - Registro de cigarrillos con persistencia en nube
//   - Generación de mensajes motivacionales con Gemini
//   - Reset automático al cambiar de día
// ============================================================

import { useState, useEffect, useCallback, useRef } from 'react';
import { User } from 'firebase/auth';
import {
  saveUserData,
  loadUserData,
  saveCigaretteLog,
  loadLogsForDate,
  calculateTotalSavings,
  FirestoreUserData,
  FirestoreLog,
} from '../lib/firebase';
import {
  generateMotivationalMessage,
  determineMoment,
  MotivationContext,
} from '../lib/gemini';
import { UserData, CigaretteLog } from '../types';

const getTodayString = () => new Date().toISOString().split('T')[0];

const calculateDailyTarget = (userData: UserData, startDate: string): number => {
  const start = new Date(startDate);
  const today = new Date();
  const daysElapsed = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const totalDays = userData.monthsToQuit * 30;
  if (daysElapsed >= totalDays) return 0;
  const reduction = (userData.cigarettesPerDay / totalDays) * daysElapsed;
  return Math.max(0, Math.round(userData.cigarettesPerDay - reduction));
};

interface SmokeFreeState {
  userData: UserData | null;
  planStartDate: string;
  isAwake: boolean;
  wakeTimeReal: number | null;
  nextCigaretteTime: number | null;
  logs: CigaretteLog[];
  dailyTarget: number;
  totalSavings: number;
  motivationalMessage: string | null;
  isLoadingMessage: boolean;
  isLoadingData: boolean;
  theme: 'light' | 'dark';
}

export function useSmokeFree(currentUser: User | null) {
  const [state, setState] = useState<SmokeFreeState>({
    userData: null,
    planStartDate: getTodayString(),
    isAwake: false,
    wakeTimeReal: null,
    nextCigaretteTime: null,
    logs: [],
    dailyTarget: 0,
    totalSavings: 0,
    motivationalMessage: null,
    isLoadingMessage: false,
    isLoadingData: true,
    theme: (localStorage.getItem('sf_theme') as 'light' | 'dark') || 'light',
  });
  
  const [currentTime, setCurrentTime] = useState(Date.now());
  const lastDayRef = useRef(getTodayString());

  // ---- Reloj ----
  useEffect(() => {
    const interval = setInterval(() => {
      const today = getTodayString();
      if (today !== lastDayRef.current) {
        // Nuevo día: reset del estado diario sin perder datos del usuario
        lastDayRef.current = today;
        setState(prev => ({
          ...prev,
          isAwake: false,
          wakeTimeReal: null,
          nextCigaretteTime: null,
          logs: [],
          dailyTarget: prev.userData
            ? calculateDailyTarget(prev.userData, prev.planStartDate)
            : 0,
        }));
      }
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // ---- Cargar datos desde Firestore cuando hay usuario ----
  useEffect(() => {
    if (!currentUser) {
      setState(prev => ({
        ...prev,
        userData: null,
        isLoadingData: false,
        logs: [],
      }));
      return;
    }

    const loadData = async () => {
      setState(prev => ({ ...prev, isLoadingData: true }));
      try {
        const [firestoreData, todayLogs, totalSavings] = await Promise.all([
          loadUserData(currentUser.uid),
          loadLogsForDate(currentUser.uid, getTodayString()),
          calculateTotalSavings(currentUser.uid),
        ]);

        if (!firestoreData) {
          setState(prev => ({ ...prev, isLoadingData: false }));
          return;
        }

        const userData: UserData = {
          name: firestoreData.name,
          cigarettesPerDay: firestoreData.cigarettesPerDay,
          packPrice: firestoreData.packPrice,
          cigarettesPerPack: firestoreData.cigarettesPerPack,
          sleepTime: firestoreData.sleepTime,
          wakeTime: firestoreData.wakeTime,
          monthsToQuit: firestoreData.monthsToQuit,
        };

        const mappedLogs: CigaretteLog[] = todayLogs.map((l, i) => ({
          id: `firestore_${i}_${l.timestamp.seconds}`,
          timestamp: l.timestamp.toMillis(),
          status: l.status,
          savings: l.savings,
        }));

        setState(prev => ({
          ...prev,
          userData,
          planStartDate: firestoreData.planStartDate,
          logs: mappedLogs,
          dailyTarget: calculateDailyTarget(userData, firestoreData.planStartDate),
          totalSavings,
          isLoadingData: false,
        }));
      } catch (error) {
        console.error('[useSmokeFree] Error cargando datos:', error);
        setState(prev => ({ ...prev, isLoadingData: false }));
      }
    };

    loadData();
  }, [currentUser]);

  // ---- Sync de tema en localStorage ----
  useEffect(() => {
    localStorage.setItem('sf_theme', state.theme);
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  // ---- Guardar datos del usuario (onboarding) ----
  const saveUser = useCallback(async (data: UserData) => {
    if (!currentUser) return;
    const today = getTodayString();
    const firestoreData: FirestoreUserData = {
      ...data,
      planStartDate: today,
    };
    await saveUserData(currentUser.uid, firestoreData);
    setState(prev => ({
      ...prev,
      userData: data,
      planStartDate: today,
      dailyTarget: data.cigarettesPerDay,
    }));
  }, [currentUser]);

  // ---- Calcular intervalo entre cigarrillos ----
  const calculateInterval = useCallback((userData: UserData): number => {
    const [sleepH, sleepM] = userData.sleepTime.split(':').map(Number);
    const [wakeH, wakeM] = userData.wakeTime.split(':').map(Number);
    const sleepMinutes = sleepH * 60 + sleepM;
    const wakeMinutes = wakeH * 60 + wakeM;
    const totalActiveMinutes = sleepMinutes > wakeMinutes
      ? sleepMinutes - wakeMinutes
      : (1440 - wakeMinutes) + sleepMinutes;
    const target = state.dailyTarget > 0 ? state.dailyTarget : userData.cigarettesPerDay;
    return totalActiveMinutes / target;
  }, [state.dailyTarget]);

  // ---- Despertar ----
  const handleWakeUp = useCallback(() => {
    if (!state.userData) return;
    setState(prev => ({
      ...prev,
      isAwake: true,
      wakeTimeReal: Date.now(),
      dailyTarget: calculateDailyTarget(prev.userData!, prev.planStartDate),
    }));
  }, [state.userData]);

  // ---- Registrar cigarrillo ----
  const handleSmoke = useCallback(async (isEarly: boolean = false) => {
    if (!state.userData || !currentUser) return;

    const now = Date.now();
    const isFirst = state.logs.length === 0;
    const costPerCig = state.userData.packPrice / state.userData.cigarettesPerPack;
    const status = isFirst ? 'first' : (isEarly ? 'early' : 'controlled');
    const savings = (isEarly || isFirst) ? 0 : costPerCig;

    // Optimistic update: actualizamos la UI antes de esperar a Firestore
    const optimisticLog: CigaretteLog = {
      id: `local_${now}`,
      timestamp: now,
      status,
      savings,
    };

    const interval = calculateInterval(state.userData);
    const nextTime = now + interval * 60000;

    setState(prev => ({
      ...prev,
      logs: [...prev.logs, optimisticLog],
      nextCigaretteTime: nextTime,
      totalSavings: prev.totalSavings + savings,
      isLoadingMessage: true,
      motivationalMessage: null,
    }));

    // Guardar en Firestore en background
    try {
      await saveCigaretteLog(currentUser.uid, { status, savings });
    } catch (err) {
      console.error('[useSmokeFree] Error guardando log:', err);
      // El log ya está en UI, no rollback para no interrumpir la UX
    }

    // Generar mensaje motivacional con Gemini
    try {
      const daysElapsed = Math.floor(
        (Date.now() - new Date(state.planStartDate).getTime()) / (1000 * 60 * 60 * 24)
      );
      const totalDays = state.userData.monthsToQuit * 30;
      const progressPercent = Math.min(100, Math.round((daysElapsed / totalDays) * 100));

      const context: MotivationContext = {
        userName: state.userData.name,
        daysInPlan: daysElapsed,
        cigarettesToday: state.logs.length + 1,
        dailyTarget: state.dailyTarget,
        totalSavings: state.totalSavings + savings,
        progressPercent,
        moment: determineMoment(isEarly, !isEarly && !isFirst),
      };

      const message = await generateMotivationalMessage(context);
      setState(prev => ({
        ...prev,
        motivationalMessage: message,
        isLoadingMessage: false,
      }));
    } catch {
      setState(prev => ({ ...prev, isLoadingMessage: false }));
    }
  }, [state, currentUser, calculateInterval]);

  // ---- Toggle tema ----
  const toggleTheme = useCallback(() => {
    setState(prev => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  }, []);

  return {
    // Estado
    ...state,
    currentTime,
    // Acciones
    saveUser,
    handleWakeUp,
    handleSmoke,
    toggleTheme,
  };
}
