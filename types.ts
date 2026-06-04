// src/types.ts
export interface UserData {
  name: string;
  cigarettesPerDay: number;
  packPrice: number;
  cigarettesPerPack: number;
  sleepTime: string;
  wakeTime: string;
  monthsToQuit: number;
}

export interface CigaretteLog {
  id: string;
  timestamp: number;
  status: 'controlled' | 'early' | 'first';
  savings: number;
}

// AppState kept for backwards-compat with src/App.tsx (localStorage version)
export interface AppState {
  userData: UserData | null;
  isAwake: boolean;
  wakeTimeReal: number | null;
  firstCigaretteTime: number | null;
  nextCigaretteTime: number | null;
  logs: CigaretteLog[];
  currentDayCigarettes: number;
  theme: 'light' | 'dark';
  lastResetDate: string;
  dailyTarget: number;
}
