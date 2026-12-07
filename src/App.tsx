import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { User } from 'firebase/auth';
import {
  Cigarette, Wallet, TrendingDown, Clock, Moon, Sun, CheckCircle2, AlertCircle,
  LogOut, Sparkles, Loader2, Target, WifiOff, Undo2, X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

import { firebaseConfigured, logoutUser, missingFirebaseVars, subscribeToAuth } from './lib/firebase';
import { cancelTimerNotification } from './lib/notifications';
import { useSmokeFree } from './hooks/useSmokeFree';
import { useNow } from './hooks/useNow';
import { useOnline } from './hooks/useOnline';
import { useTheme } from './hooks/useTheme';
import AuthScreen from './screens/AuthScreen';
import Onboarding from './screens/Onboarding';
import type { CigaretteLog, Theme } from './types';

type AppState = ReturnType<typeof useSmokeFree>;

const money = (n: number) => `$${n.toFixed(2)}`;
const clockTime = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** 3725000 ms → "1:02:05" */
function formatDuration(ms: number): string {
  const s = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h > 0 ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

// ── Raíz: configuración → sesión → app ──────────────────────

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const online = useOnline();
  const [currentUser, setCurrentUser] = useState<User | null | 'loading'>('loading');
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseConfigured) return undefined;
    try {
      return subscribeToAuth(setCurrentUser);
    } catch (error) {
      setInitError(error instanceof Error ? error.message : String(error));
      return undefined;
    }
  }, []);

  if (!firebaseConfigured) {
    return (
      <MessageScreen
        theme={theme}
        title="Falta configurar Firebase"
        body={
          <>
            <p>La app no encontró estos valores en el archivo .env:</p>
            <ul className="font-mono text-xs space-y-1 my-3">
              {missingFirebaseVars.map(name => (
                <li key={name}>{name}</li>
              ))}
            </ul>
            <p>
              Copia .env.example como .env, pega los datos de tu app web de Firebase y vuelve a
              compilar la app (npm run build). Los pasos completos están en el README.
            </p>
          </>
        }
      />
    );
  }

  if (initError) {
    return (
      <MessageScreen
        theme={theme}
        title="No se pudo iniciar Firebase"
        body={<p>{initError} Revisa los valores VITE_FIREBASE_* del .env y vuelve a compilar.</p>}
      />
    );
  }

  if (currentUser === 'loading') return <Splash theme={theme} offline={!online} />;
  if (!currentUser) return <AuthScreen theme={theme} />;

  return (
    <MainApp currentUser={currentUser} theme={theme} online={online} onToggleTheme={toggleTheme} />
  );
}

// ── App con sesión iniciada ─────────────────────────────────

interface MainAppProps {
  currentUser: User;
  theme: Theme;
  online: boolean;
  onToggleTheme: () => void;
}

function MainApp({ currentUser, theme, online, onToggleTheme }: MainAppProps) {
  const app = useSmokeFree(currentUser);

  const logout = async () => {
    if (!window.confirm('¿Cerrar sesión?')) return;
    await cancelTimerNotification();
    await logoutUser();
  };

  let screen: ReactNode;
  if (app.phase === 'error') {
    screen = (
      <MessageScreen
        theme={theme}
        title="No se pudieron cargar tus datos"
        body={<p>{app.loadError}</p>}
        actions={
          <>
            <PrimaryButton theme={theme} onClick={app.retry}>Reintentar</PrimaryButton>
            <button
              type="button"
              onClick={logout}
              className={`w-full py-3 text-sm font-medium ${
                theme === 'dark' ? 'text-zinc-400' : 'text-zinc-500'
              }`}
            >
              Cerrar sesión
            </button>
          </>
        }
      />
    );
  } else if (app.phase === 'loading') {
    screen = <Splash theme={theme} offline={!online} />;
  } else if (app.phase === 'onboarding') {
    screen = (
      <Onboarding
        theme={theme}
        defaultName={(currentUser.email ?? '').split('@')[0]}
        onComplete={app.saveProfile}
      />
    );
  } else {
    screen = (
      <Home app={app} theme={theme} online={online} onToggleTheme={onToggleTheme} onLogout={logout} />
    );
  }

  return (
    <>
      {screen}
      <AnimatePresence>
        {app.notice && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className={`fixed bottom-4 left-4 right-4 max-w-md mx-auto z-50 flex items-start gap-3 p-4 rounded-2xl border shadow-lg text-sm ${
              theme === 'dark'
                ? 'bg-zinc-900 border-red-800/40 text-red-300'
                : 'bg-white border-red-200 text-red-700'
            }`}
          >
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <p className="flex-1">{app.notice}</p>
            <button type="button" onClick={app.dismissNotice} aria-label="Cerrar aviso">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ── Pantalla principal ──────────────────────────────────────

interface HomeProps {
  app: AppState;
  theme: Theme;
  online: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
}

function Home({ app, theme, online, onToggleTheme, onLogout }: HomeProps) {
  const { profile, logs, target, planDay, totalDays, coach } = app;
  const isDark = theme === 'dark';
  if (!profile) return null;

  const planDone = planDay > totalDays;

  const confirmUndo = () => {
    if (window.confirm('¿Borrar el último registro?')) app.undoLast();
  };

  const iconButton = `p-2 rounded-xl transition-colors ${
    isDark
      ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
      : 'text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100'
  }`;

  return (
    <div
      className="min-h-screen transition-colors duration-300 pb-20"
      style={{ backgroundColor: isDark ? '#09090b' : '#fafafa' }}
    >
      <header
        className="border-b px-6 py-4 sticky top-0 z-10 flex justify-between items-center"
        style={{
          backgroundColor: isDark ? '#18181b' : '#ffffff',
          borderColor: isDark ? '#27272a' : '#e4e4e7',
        }}
      >
        <div>
          <h1 className={`text-xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
            SmokeFree
          </h1>
          <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
            Hola, {profile.name} 👋
          </p>
        </div>
        <div className="flex items-center gap-1">
          {!online && (
            <span
              className={`flex items-center gap-1 text-xs mr-1 ${
                isDark ? 'text-amber-400' : 'text-amber-600'
              }`}
              title="Tus registros se guardan en el teléfono y se sincronizan al volver internet"
            >
              <WifiOff size={14} /> Sin conexión
            </span>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            className={iconButton}
            aria-label={isDark ? 'Usar tema claro' : 'Usar tema oscuro'}
          >
            {isDark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className={iconButton}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <LogOut size={20} />
          </button>
        </div>
      </header>

      <main className="max-w-md mx-auto p-6 space-y-6">
        {/* Plan */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-2xl p-4 border flex items-center gap-3 ${
            isDark ? 'bg-emerald-900/20 border-emerald-800/30' : 'bg-emerald-50 border-emerald-200'
          }`}
        >
          <Target className="text-emerald-500 shrink-0" size={20} />
          <div>
            <p className={`text-sm font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-800'}`}>
              {planDone ? '¡Plan completado!' : `Plan de reducción: día ${planDay} de ${totalDays}`}
            </p>
            <p className={`text-xs ${isDark ? 'text-emerald-500' : 'text-emerald-600'}`}>
              Meta de hoy: {target} cigarrillo{target !== 1 ? 's' : ''} (fumabas {profile.cigarettesPerDay})
            </p>
          </div>
        </motion.div>

        {/* Estadísticas */}
        <div className="grid grid-cols-2 gap-4">
          <StatCard
            icon={<Wallet className="text-emerald-500" size={20} />}
            label="Ahorro hoy"
            value={money(app.todaySavings)}
            sub={`Total: ${money(app.totalSavings)}`}
            theme={theme}
          />
          <StatCard
            icon={<TrendingDown className="text-blue-500" size={20} />}
            label="Cigarrillos"
            value={`${logs.length} / ${target}`}
            sub={logs.length <= target ? '✓ Dentro de la meta' : '⚠ Meta superada'}
            theme={theme}
          />
        </div>

        {/* Coach IA */}
        <AnimatePresence>
          {coach && (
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
                <p
                  className={`text-xs font-bold uppercase tracking-wider mb-1 ${
                    isDark ? 'text-zinc-500' : 'text-zinc-400'
                  }`}
                >
                  Coach IA
                </p>
                {coach.loading ? (
                  <div className="flex items-center gap-2">
                    <Loader2 size={14} className="animate-spin text-zinc-400" />
                    <span className={`text-sm italic ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                      Generando mensaje...
                    </span>
                  </div>
                ) : (
                  <p className={`text-sm leading-relaxed ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                    {coach.text}
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Acción principal */}
        <ActionArea app={app} theme={theme} />

        {/* Registro del día */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className={`font-bold flex items-center gap-2 ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
              <Clock size={18} /> Registro de hoy{logs.length > 0 ? ` (${logs.length})` : ''}
            </h3>
            {logs.length > 0 && (
              <button
                type="button"
                onClick={confirmUndo}
                className={`flex items-center gap-1 text-xs font-medium ${
                  isDark ? 'text-zinc-400 hover:text-zinc-100' : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <Undo2 size={14} /> Deshacer último
              </button>
            )}
          </div>
          {logs.length === 0 ? (
            <p className={`text-center py-8 text-sm italic ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
              Aún no hay registros para hoy.
            </p>
          ) : (
            <div
              className="scroll-list max-h-[22rem] overflow-y-auto overscroll-contain space-y-3 pr-1"
              data-testid="log-list"
            >
              {logs
                .slice()
                .reverse()
                .map(log => <LogEntry key={log.id} log={log} theme={theme} />)}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

// ── Piezas ──────────────────────────────────────────────────

function StatCard({
  icon, label, value, sub, theme,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  sub?: string;
  theme: Theme;
}) {
  const isDark = theme === 'dark';
  return (
    <div
      className="p-4 rounded-2xl border shadow-sm"
      style={{
        backgroundColor: isDark ? '#18181b' : '#ffffff',
        borderColor: isDark ? '#27272a' : '#f4f4f5',
      }}
    >
      <div className="flex items-center gap-2 mb-1">
        {icon}
        <span
          className={`text-[10px] font-bold uppercase tracking-wider ${
            isDark ? 'text-zinc-500' : 'text-zinc-400'
          }`}
        >
          {label}
        </span>
      </div>
      <p className={`text-xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>{value}</p>
      {sub && <p className={`text-xs mt-0.5 ${isDark ? 'text-zinc-600' : 'text-zinc-400'}`}>{sub}</p>}
    </div>
  );
}

function PrimaryButton({
  theme, onClick, children,
}: {
  theme: Theme;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full py-4 rounded-2xl font-semibold transition-all active:scale-95 flex items-center justify-center gap-2 ${
        theme === 'dark'
          ? 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
          : 'bg-zinc-900 text-white hover:bg-zinc-800'
      }`}
    >
      {children}
    </button>
  );
}

/** Despertar, cuenta atrás y botones. Es el único componente que se actualiza cada segundo. */
function ActionArea({ app, theme }: { app: AppState; theme: Theme }) {
  const isDark = theme === 'dark';
  const now = useNow(1000);
  const { target, nextAt, wakeAt, isAwake, logs } = app;
  const smoked = logs.length;

  const subtle = isDark ? 'text-zinc-500' : 'text-zinc-400';
  const card = (children: ReactNode) => (
    <div
      className="rounded-3xl p-8 shadow-sm border flex flex-col items-center text-center space-y-6"
      style={{
        backgroundColor: isDark ? '#18181b' : '#ffffff',
        borderColor: isDark ? '#27272a' : '#f4f4f5',
      }}
    >
      {children}
    </div>
  );

  if (!isAwake || wakeAt === null) {
    return card(
      <>
        <div
          className={`w-20 h-20 rounded-full flex items-center justify-center ${
            isDark ? 'bg-amber-900/20 text-amber-400' : 'bg-amber-50 text-amber-500'
          }`}
        >
          <Sun size={40} />
        </div>
        <div>
          <h2 className={`text-2xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
            ¿Ya despertaste?
          </h2>
          <p className={`mt-1 text-sm ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
            Meta de hoy: {target} cigarrillo{target !== 1 ? 's' : ''}
          </p>
        </div>
        <PrimaryButton theme={theme} onClick={app.wakeUp}>DESPERTÉ</PrimaryButton>
      </>,
    );
  }

  const mode: 'first' | 'waiting' | 'ready' | 'done' =
    target <= 0 || smoked >= target ? 'done'
    : smoked === 0 ? 'first'
    : nextAt !== null && now < nextAt ? 'waiting'
    : 'ready';

  const bigClock = (text: string, className: string) => (
    <div className={`text-5xl font-mono font-bold tracking-tighter ${className}`}>{text}</div>
  );
  const eyebrow = (text: string) => (
    <p className={`text-xs font-bold uppercase tracking-widest ${subtle}`}>{text}</p>
  );
  const plainClock = isDark ? 'text-zinc-100' : 'text-zinc-900';

  return card(
    <>
      {mode === 'first' && (
        <div className="space-y-2">
          {eyebrow('Sin fumar desde que despertaste')}
          {bigClock(formatDuration(now - wakeAt), plainClock)}
          <p className={`text-xs ${subtle}`}>Cuanto más esperas, más ahorras.</p>
        </div>
      )}
      {mode === 'waiting' && nextAt !== null && (
        <div className="space-y-2">
          {eyebrow('Tiempo para el próximo')}
          {bigClock(formatDuration(nextAt - now), plainClock)}
          <p className={`text-xs ${subtle}`}>Programado: {clockTime(nextAt)}</p>
        </div>
      )}
      {mode === 'ready' && nextAt !== null && (
        <div className="space-y-2">
          {eyebrow('¡Puedes fumar!')}
          {bigClock(formatDuration(now - nextAt), 'text-emerald-500 animate-pulse-soft')}
          <p className={`text-xs ${subtle}`}>Tiempo desde que terminó tu espera.</p>
        </div>
      )}
      {mode === 'done' && (
        <p className={`text-sm leading-relaxed ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>
          {target <= 0
            ? 'Hoy tu meta es 0 cigarrillos: llegaste al final del plan.'
            : `Usaste ${target === 1 ? 'el cigarrillo' : `los ${target} cigarrillos`} de hoy. Si fumas otro, regístralo igual: así ves tu progreso real.`}
        </p>
      )}

      <div className="w-full space-y-3">
        {(mode === 'first' || mode === 'ready') && (
          <PrimaryButton theme={theme} onClick={app.smoke}>
            <Cigarette size={20} />
            {mode === 'first' ? 'PRIMER CIGARRILLO' : 'FUMÉ'}
          </PrimaryButton>
        )}
        {(mode === 'waiting' || mode === 'done') && (
          <button
            type="button"
            onClick={app.smoke}
            className={`w-full py-3 font-medium transition-colors text-sm ${
              isDark ? 'text-zinc-400 hover:text-red-400' : 'text-zinc-500 hover:text-red-500'
            }`}
          >
            {mode === 'waiting' ? 'No pude esperar (fumé antes)' : 'Fumé (fuera de la meta)'}
          </button>
        )}
      </div>
    </>,
  );
}

const LOG_STYLES: Record<
  CigaretteLog['status'],
  { label: string; icon: ReactNode; light: string; dark: string }
> = {
  first: {
    label: 'Primer cigarrillo',
    icon: <Sun size={16} />,
    light: 'bg-blue-50 text-blue-500',
    dark: 'bg-blue-900/20 text-blue-400',
  },
  controlled: {
    label: 'Controlado',
    icon: <CheckCircle2 size={16} />,
    light: 'bg-emerald-50 text-emerald-500',
    dark: 'bg-emerald-900/20 text-emerald-400',
  },
  early: {
    label: 'Adelantado',
    icon: <AlertCircle size={16} />,
    light: 'bg-red-50 text-red-500',
    dark: 'bg-red-900/20 text-red-400',
  },
  over: {
    label: 'Fuera de la meta',
    icon: <AlertCircle size={16} />,
    light: 'bg-amber-50 text-amber-600',
    dark: 'bg-amber-900/20 text-amber-400',
  },
};

function LogEntry({ log, theme }: { log: CigaretteLog; theme: Theme }) {
  const isDark = theme === 'dark';
  const style = LOG_STYLES[log.status];

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      className={`p-4 rounded-2xl border flex items-center justify-between ${
        isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-100'
      }`}
    >
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-full ${isDark ? style.dark : style.light}`}>{style.icon}</div>
        <div>
          <p className={`text-sm font-semibold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
            {style.label}
          </p>
          <p className={`text-xs ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
            {clockTime(log.timestamp)}
          </p>
        </div>
      </div>
      <p
        className={`text-sm font-bold ${
          log.savings > 0
            ? isDark ? 'text-emerald-400' : 'text-emerald-600'
            : isDark ? 'text-zinc-600' : 'text-zinc-400'
        }`}
      >
        {log.savings > 0 ? `+${money(log.savings)}` : '$0.00'}
      </p>
    </motion.div>
  );
}

// ── Pantallas de estado ─────────────────────────────────────

function Splash({ theme, offline }: { theme: Theme; offline: boolean }) {
  const isDark = theme === 'dark';
  return (
    <div
      className="min-h-screen flex items-center justify-center px-6"
      style={{ backgroundColor: isDark ? '#09090b' : '#fafafa' }}
    >
      <div className="space-y-4 text-center">
        <Loader2 className={`animate-spin mx-auto ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`} size={32} />
        <p className={`text-sm ${isDark ? 'text-zinc-500' : 'text-zinc-500'}`}>
          {offline ? 'Sin conexión. Se cargará cuando vuelva internet.' : 'Cargando SmokeFree...'}
        </p>
      </div>
    </div>
  );
}

function MessageScreen({
  theme, title, body, actions,
}: {
  theme: Theme;
  title: string;
  body: ReactNode;
  actions?: ReactNode;
}) {
  const isDark = theme === 'dark';
  return (
    <div
      className="min-h-screen flex items-center justify-center p-6"
      style={{ backgroundColor: isDark ? '#09090b' : '#fafafa' }}
    >
      <div className="w-full max-w-sm space-y-5">
        <div
          className={`w-14 h-14 rounded-2xl flex items-center justify-center ${
            isDark ? 'bg-amber-900/20 text-amber-400' : 'bg-amber-50 text-amber-500'
          }`}
        >
          <AlertCircle size={28} />
        </div>
        <h1 className={`text-2xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>{title}</h1>
        <div className={`text-sm leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>{body}</div>
        {actions && <div className="space-y-2 pt-2">{actions}</div>}
      </div>
    </div>
  );
}
