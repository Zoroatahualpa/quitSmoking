// src/App.tsx
import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  Cigarette, Wallet, TrendingDown, Clock,
  Moon, Sun, CheckCircle2, AlertCircle, ChevronRight,
  LogOut, Sparkles, Loader2, Target,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

import { subscribeToAuth, logoutUser } from './lib/firebase';
import { useSmokeFree } from './hooks/useSmokeFree';
import AuthScreen from './screens/AuthScreen';
import { UserData, CigaretteLog } from './types';

// ── Root component ──────────────────────────────────────────
export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null | 'loading'>('loading');

  useEffect(() => {
    const unsub = subscribeToAuth(user => setCurrentUser(user));
    return unsub;
  }, []);

  if (currentUser === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950">
        <div className="space-y-4 text-center">
          <div className="w-12 h-12 border-2 border-zinc-600 border-t-zinc-100 rounded-full animate-spin mx-auto" />
          <p className="text-zinc-500 text-sm">Cargando SmokeFree...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthScreen theme="light" onSuccess={() => {}} />;
  }

  return <MainApp currentUser={currentUser} />;
}

// ── Main app (requires authenticated user) ──────────────────
function MainApp({ currentUser }: { currentUser: User }) {
  const {
    userData, planStartDate, isAwake, nextCigaretteTime, logs,
    dailyTarget, totalSavings, motivationalMessage, isLoadingMessage,
    isLoadingData, theme, currentTime,
    saveUser, handleWakeUp, handleSmoke, toggleTheme,
  } = useSmokeFree(currentUser);

  const isDark = theme === 'dark';

  const handleLogout = async () => {
    if (window.confirm('¿Cerrar sesión?')) await logoutUser();
  };

  if (isLoadingData) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: isDark ? '#09090b' : '#fafafa' }}
      >
        <Loader2 className={`animate-spin ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`} size={32} />
      </div>
    );
  }

  if (!userData) {
    return <Onboarding onComplete={saveUser} userEmail={currentUser.email ?? ''} />;
  }

  return (
    <div
      className="min-h-screen transition-colors duration-300 pb-20"
      style={{ backgroundColor: isDark ? '#09090b' : '#fafafa' }}
    >
      {/* Header */}
      <header
        className="border-b px-6 py-4 sticky top-0 z-10 flex justify-between items-center"
        style={{
          backgroundColor: isDark ? '#18181b' : '#ffffff',
          borderColor:     isDark ? '#27272a' : '#e4e4e7',
        }}
      >
        <div>
          <h1 className={`text-xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
            SmokeFree
          </h1>
          <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
            Hola, {userData.name} 👋
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={toggleTheme}
            className={`p-2 rounded-xl transition-colors ${
              isDark
                ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
                : 'text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100'
            }`}
          >
            {isDark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <button
            onClick={handleLogout}
            className={`p-2 rounded-xl transition-colors ${
              isDark
                ? 'text-zinc-400 hover:text-red-400 hover:bg-zinc-800'
                : 'text-zinc-400 hover:text-red-500 hover:bg-zinc-100'
            }`}
            title="Cerrar sesión"
          >
            <LogOut size={20} />
          </button>
        </div>
      </header>

      <main className="max-w-md mx-auto p-6 space-y-6">
        {/* Plan banner */}
        {dailyTarget < userData.cigarettesPerDay && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`rounded-2xl p-4 border flex items-center gap-3 ${
              isDark
                ? 'bg-emerald-900/20 border-emerald-800/30'
                : 'bg-emerald-50 border-emerald-200'
            }`}
          >
            <Target className="text-emerald-500 shrink-0" size={20} />
            <div>
              <p className={`text-sm font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-800'}`}>
                Plan de reducción activo
              </p>
              <p className={`text-xs ${isDark ? 'text-emerald-500' : 'text-emerald-600'}`}>
                Meta de hoy: {dailyTarget} cigarrillo{dailyTarget !== 1 ? 's' : ''}{' '}
                (de {userData.cigarettesPerDay})
              </p>
            </div>
          </motion.div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4">
          <StatCard
            icon={<Wallet className="text-emerald-500" size={20} />}
            label="Ahorro Hoy"
            value={`$${logs.reduce((a, l) => a + l.savings, 0).toFixed(2)}`}
            sub={`Total: $${totalSavings.toFixed(2)}`}
            theme={theme}
          />
          <StatCard
            icon={<TrendingDown className="text-blue-500" size={20} />}
            label="Cigarrillos"
            value={`${logs.length} / ${dailyTarget || userData.cigarettesPerDay}`}
            sub={logs.length <= dailyTarget ? '✓ Dentro de la meta' : '⚠ Meta superada'}
            theme={theme}
          />
        </div>

        {/* Gemini motivational message */}
        <AnimatePresence>
          {(motivationalMessage || isLoadingMessage) && (
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className={`rounded-2xl p-4 border flex gap-3 ${
                isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-100'
              }`}
            >
              <Sparkles
                className={`shrink-0 mt-0.5 ${isDark ? 'text-amber-400' : 'text-amber-500'}`}
                size={18}
              />
              <div>
                <p className={`text-xs font-bold uppercase tracking-wider mb-1 ${
                  isDark ? 'text-zinc-500' : 'text-zinc-400'
                }`}>
                  Coach IA
                </p>
                {isLoadingMessage ? (
                  <div className="flex items-center gap-2">
                    <Loader2 size={14} className="animate-spin text-zinc-400" />
                    <span className={`text-sm italic ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                      Generando mensaje...
                    </span>
                  </div>
                ) : (
                  <p className={`text-sm leading-relaxed ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                    {motivationalMessage}
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Action area */}
        <div
          className="rounded-3xl p-8 shadow-sm border flex flex-col items-center text-center space-y-6"
          style={{
            backgroundColor: isDark ? '#18181b' : '#ffffff',
            borderColor:     isDark ? '#27272a' : '#f4f4f5',
          }}
        >
          {!isAwake ? (
            <>
              <div className={`w-20 h-20 rounded-full flex items-center justify-center ${
                isDark ? 'bg-amber-900/20 text-amber-400' : 'bg-amber-50 text-amber-500'
              }`}>
                <Sun size={40} />
              </div>
              <div>
                <h2 className={`text-2xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
                  ¿Ya despertaste?
                </h2>
                <p className={`mt-1 text-sm ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  Meta de hoy: {dailyTarget || userData.cigarettesPerDay} cigarrillos
                </p>
              </div>
              <button
                onClick={handleWakeUp}
                className={`w-full py-4 rounded-2xl font-semibold transition-all active:scale-95 ${
                  isDark
                    ? 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
                    : 'bg-zinc-900 text-white   hover:bg-zinc-800'
                }`}
              >
                DESPERTÉ
              </button>
            </>
          ) : (
            <>
              <TimerDisplay
                nextTime={nextCigaretteTime}
                currentTime={currentTime}
                isFirst={logs.length === 0}
                theme={theme}
              />
              <div className="w-full space-y-3">
                <button
                  onClick={() =>
                    handleSmoke(
                      nextCigaretteTime ? currentTime < nextCigaretteTime : false,
                    )
                  }
                  className={`w-full py-4 rounded-2xl font-semibold transition-all active:scale-95 flex items-center justify-center gap-2 ${
                    isDark
                      ? 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
                      : 'bg-zinc-900 text-white   hover:bg-zinc-800'
                  }`}
                >
                  <Cigarette size={20} />
                  {logs.length === 0 ? 'PRIMER CIGARRILLO' : 'FUMÉ'}
                </button>
                {nextCigaretteTime && currentTime < nextCigaretteTime && (
                  <button
                    onClick={() => handleSmoke(true)}
                    className={`w-full py-3 font-medium transition-colors text-sm ${
                      isDark
                        ? 'text-zinc-400 hover:text-red-400'
                        : 'text-zinc-500 hover:text-red-500'
                    }`}
                  >
                    No pude esperar (Fumé antes)
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Daily log */}
        <div className="space-y-3">
          <h3 className={`font-bold flex items-center gap-2 ${
            isDark ? 'text-zinc-100' : 'text-zinc-900'
          }`}>
            <Clock size={18} /> Registro de hoy
          </h3>
          {logs.length === 0 ? (
            <p className={`text-center py-8 text-sm italic ${
              isDark ? 'text-zinc-500' : 'text-zinc-400'
            }`}>
              Aún no hay registros para hoy.
            </p>
          ) : (
            logs
              .slice()
              .reverse()
              .map(log => <LogEntry key={log.id} log={log} theme={theme} />)
          )}
        </div>
      </main>
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────

function StatCard({
  icon, label, value, sub, theme,
}: {
  icon: React.ReactNode; label: string; value: string; sub?: string; theme: 'light' | 'dark';
}) {
  const isDark = theme === 'dark';
  return (
    <div
      className="p-4 rounded-2xl border shadow-sm"
      style={{
        backgroundColor: isDark ? '#18181b' : '#ffffff',
        borderColor:     isDark ? '#27272a' : '#f4f4f5',
      }}
    >
      <div className="flex items-center gap-2 mb-1">
        {icon}
        <span className={`text-[10px] font-bold uppercase tracking-wider ${
          isDark ? 'text-zinc-500' : 'text-zinc-400'
        }`}>
          {label}
        </span>
      </div>
      <p className={`text-xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
        {value}
      </p>
      {sub && (
        <p className={`text-xs mt-0.5 ${isDark ? 'text-zinc-600' : 'text-zinc-400'}`}>
          {sub}
        </p>
      )}
    </div>
  );
}

function TimerDisplay({
  nextTime, currentTime, isFirst, theme,
}: {
  nextTime: number | null; currentTime: number; isFirst: boolean; theme: 'light' | 'dark';
}) {
  const isDark = theme === 'dark';

  if (isFirst) {
    return (
      <p className={`text-sm ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
        Esperando tu primer cigarrillo del día
      </p>
    );
  }
  if (!nextTime) return null;

  const diff   = nextTime - currentTime;
  const isOver = diff <= 0;

  const fmt = (ms: number) => {
    const s = Math.floor(Math.abs(ms) / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h > 0 ? h + ':' : ''}${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-2">
      <p className={`text-xs font-bold uppercase tracking-widest ${
        isDark ? 'text-zinc-500' : 'text-zinc-400'
      }`}>
        {isOver ? '¡PUEDES FUMAR!' : 'TIEMPO PARA EL PRÓXIMO'}
      </p>
      <div className={`text-5xl font-mono font-bold tracking-tighter ${
        isOver
          ? 'text-emerald-500 animate-pulse-soft'
          : isDark ? 'text-zinc-100' : 'text-zinc-900'
      }`}>
        {fmt(diff)}
      </div>
      {!isOver && (
        <p className={`text-xs ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
          Programado: {new Date(nextTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </p>
      )}
    </div>
  );
}

function LogEntry({ log, theme }: { log: CigaretteLog; theme: 'light' | 'dark' }) {
  const isDark      = theme === 'dark';
  const isControlled = log.status === 'controlled';
  const isFirst      = log.status === 'first';

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      className={`p-4 rounded-2xl border flex items-center justify-between ${
        isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-100'
      }`}
    >
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-full ${
          isControlled
            ? isDark ? 'bg-emerald-900/20 text-emerald-400' : 'bg-emerald-50 text-emerald-500'
            : isFirst
            ? isDark ? 'bg-blue-900/20    text-blue-400'    : 'bg-blue-50    text-blue-500'
            : isDark ? 'bg-red-900/20     text-red-400'     : 'bg-red-50     text-red-500'
        }`}>
          {isControlled ? <CheckCircle2 size={16} /> : isFirst ? <Sun size={16} /> : <AlertCircle size={16} />}
        </div>
        <div>
          <p className={`text-sm font-semibold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
            {isControlled ? 'Controlado' : isFirst ? 'Primer cigarrillo' : 'Adelantado'}
          </p>
          <p className={`text-xs ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
            {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      </div>
      <p className={`text-sm font-bold ${
        log.savings > 0
          ? isDark ? 'text-emerald-400' : 'text-emerald-600'
          : isDark ? 'text-zinc-600'   : 'text-zinc-400'
      }`}>
        {log.savings > 0 ? `+$${log.savings.toFixed(2)}` : '$0.00'}
      </p>
    </motion.div>
  );
}

// ── Onboarding ──────────────────────────────────────────────
function Onboarding({
  onComplete,
  userEmail,
}: {
  onComplete: (d: UserData) => void;
  userEmail: string;
}) {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState<UserData>({
    name:              userEmail.split('@')[0] || '',
    cigarettesPerDay:  20,
    packPrice:         5.0,
    cigarettesPerPack: 20,
    sleepTime:         '23:00',
    wakeTime:          '07:00',
    monthsToQuit:      6,
  });

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <div className="p-6 flex-1 max-w-md mx-auto w-full flex flex-col justify-center space-y-8">
        {/* Progress */}
        <div className="space-y-2">
          <div className="flex gap-1">
            {[1, 2, 3, 4].map(i => (
              <div
                key={i}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  i <= step ? 'bg-zinc-900' : 'bg-zinc-100'
                }`}
              />
            ))}
          </div>
          <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">
            Paso {step} de 4
          </p>
        </div>

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="s1"
              initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div>
                <h2 className="text-3xl font-bold">¡Bienvenido!</h2>
                <p className="text-zinc-500 mt-1">Empecemos con tu plan personalizado.</p>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase text-zinc-400">Tu nombre</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ej. Juan"
                  className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none focus:border-zinc-900 transition-colors"
                />
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="s2"
              initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div>
                <h2 className="text-3xl font-bold">Tus hábitos</h2>
                <p className="text-zinc-500 mt-1">Cuéntanos sobre tu consumo actual.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-zinc-400">Cigarrillos/día</label>
                  <input type="number" min="1" value={formData.cigarettesPerDay}
                    onChange={e => setFormData({ ...formData, cigarettesPerDay: Number(e.target.value) })}
                    className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-zinc-400">Precio paquete ($)</label>
                  <input type="number" step="0.01" min="0.01" value={formData.packPrice}
                    onChange={e => setFormData({ ...formData, packPrice: Number(e.target.value) })}
                    className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none" />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase text-zinc-400">Cigarrillos por paquete</label>
                <input type="number" min="1" value={formData.cigarettesPerPack}
                  onChange={e => setFormData({ ...formData, cigarettesPerPack: Number(e.target.value) })}
                  className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none" />
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="s3"
              initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div>
                <h2 className="text-3xl font-bold">Tus horarios</h2>
                <p className="text-zinc-500 mt-1">Para calcular los intervalos correctamente.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-zinc-400 flex items-center gap-1">
                    <Sun size={12} /> Despertar
                  </label>
                  <input type="time" value={formData.wakeTime}
                    onChange={e => setFormData({ ...formData, wakeTime: e.target.value })}
                    className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-zinc-400 flex items-center gap-1">
                    <Moon size={12} /> Dormir
                  </label>
                  <input type="time" value={formData.sleepTime}
                    onChange={e => setFormData({ ...formData, sleepTime: e.target.value })}
                    className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none" />
                </div>
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="s4"
              initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div>
                <h2 className="text-3xl font-bold">Tu meta</h2>
                <p className="text-zinc-500 mt-1">¿En cuánto tiempo quieres dejar de fumar?</p>
              </div>
              <select
                value={formData.monthsToQuit}
                onChange={e => setFormData({ ...formData, monthsToQuit: Number(e.target.value) })}
                className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl outline-none"
              >
                <option value={1}>1 mes (Intenso)</option>
                <option value={3}>3 meses (Recomendado)</option>
                <option value={6}>6 meses (Gradual)</option>
                <option value={12}>12 meses (Largo plazo)</option>
              </select>
              <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
                <p className="text-emerald-800 text-sm font-medium">
                  ¡Un paso hacia una vida más saludable!
                </p>
                <p className="text-emerald-600 text-xs mt-1">
                  De {formData.cigarettesPerDay} cig/día a 0 en {formData.monthsToQuit} mes
                  {formData.monthsToQuit > 1 ? 'es' : ''}.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex gap-3 pt-4">
          {step > 1 && (
            <button
              onClick={() => setStep(s => s - 1)}
              className="flex-1 py-4 bg-zinc-100 text-zinc-900 rounded-2xl font-semibold hover:bg-zinc-200 transition-all"
            >
              Atrás
            </button>
          )}
          <button
            onClick={step === 4 ? () => onComplete(formData) : () => setStep(s => s + 1)}
            disabled={step === 1 && !formData.name.trim()}
            className="flex-[2] py-4 bg-zinc-900 text-white rounded-2xl font-semibold hover:bg-zinc-800 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {step === 4 ? 'EMPEZAR AHORA' : 'Siguiente'}
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
