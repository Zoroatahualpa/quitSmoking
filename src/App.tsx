import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { User } from 'firebase/auth';
import {
  Wallet, TrendingDown, Clock, Moon, Sun, CheckCircle2, AlertCircle,
  LogOut, Target, WifiOff, Undo2, X, Sprout, SlidersHorizontal,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

import { firebaseConfigured, logoutUser, missingFirebaseVars, subscribeToAuth } from './lib/firebase';
import { cancelTimerNotification } from './lib/notifications';
import { formatClock, formatInterval, formatUsd } from './lib/format';
import { AJUSTE_DIAS } from './lib/plan';
import { useSmokeFree } from './hooks/useSmokeFree';
import { useOnline } from './hooks/useOnline';
import { useTheme } from './hooks/useTheme';
import AuthScreen from './screens/AuthScreen';
import Onboarding from './screens/Onboarding';
import { ActionArea } from './components/ActionArea';
import { CoachCard } from './components/CoachCard';
import { EditPlanModal } from './components/EditPlanModal';
import { BatteryTip, PauseModal, WakeQuestionModal } from './components/Modals';
import { SleepingView } from './components/SleepingView';
import { InfoCard, MessageScreen, PrimaryButton, Splash, StatCard, TextButton } from './components/ui';
import type { CigaretteLog, Theme } from './types';

type AppState = ReturnType<typeof useSmokeFree>;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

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

      {app.pause && (
        <PauseModal
          theme={theme}
          pause={app.pause}
          coach={app.coach}
          onWait={app.cancelPause}
          onConfirm={app.confirmSmoke}
        />
      )}
      {app.wakeQuestion && (
        <WakeQuestionModal
          theme={theme}
          onYes={() => app.answerWake(true)}
          onNo={() => app.answerWake(false)}
          onCancel={app.dismissWakeQuestion}
        />
      )}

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
  const { profile, cycle } = app;
  const isDark = theme === 'dark';
  const [editingPlan, setEditingPlan] = useState(false);
  if (!profile || !cycle) return null;

  const open = cycle.phase === 'awake' ? cycle.latest : null;
  const planContext = open
    ? { refDayKey: open.day.dayKey, baseline: open.day.baseline, awakeMin: open.day.awakeMin, currentTarget: open.day.target }
    : { refDayKey: cycle.preview.dateKey, baseline: cycle.preview.baseline, awakeMin: cycle.preview.awakeMin, currentTarget: cycle.preview.target };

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
            onClick={() => setEditingPlan(true)}
            className={iconButton}
            aria-label="Editar plan"
            title="Editar plan"
          >
            <SlidersHorizontal size={20} />
          </button>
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
        {cycle.pendingBase && (
          <PendingBaseCard
            theme={theme}
            pending={cycle.pendingBase}
            isToday={cycle.latest?.day.dayKey === cycle.pendingBase.dayKey}
            onAnswer={app.answerBase}
          />
        )}

        <BatteryTip theme={theme} />

        {cycle.phase === 'awake' && cycle.latest ? (
          <AwakeView app={app} theme={theme} onEditPlan={() => setEditingPlan(true)} />
        ) : (
          <SleepingView
            cycle={cycle}
            theme={theme}
            coach={app.coach}
            onWake={app.wakeUp}
            onSmoke={app.smoke}
            onEditPlan={() => setEditingPlan(true)}
          />
        )}
      </main>

      {editingPlan && (
        <EditPlanModal
          theme={theme}
          currentMonths={profile.monthsToQuit}
          currentPlanDay={cycle.planDay}
          currentTarget={planContext.currentTarget}
          baseline={planContext.baseline}
          awakeMin={planContext.awakeMin}
          refDayKey={planContext.refDayKey}
          appliesNow={open !== null}
          onSave={app.savePlan}
          onClose={() => setEditingPlan(false)}
        />
      )}
    </div>
  );
}

/** Día abierto: plan, ahorro, cuenta atrás y registros. */
function AwakeView({ app, theme, onEditPlan }: { app: AppState; theme: Theme; onEditPlan: () => void }) {
  const { profile, cycle, logs, coach } = app;
  const isDark = theme === 'dark';
  if (!profile || !cycle || !cycle.latest) return null;

  const latest = cycle.latest;
  const { day, smoked } = latest;
  const target = day.target;
  const planDone = cycle.planDay > cycle.totalDays;

  const confirmUndo = () => {
    if (window.confirm('¿Borrar el último registro?')) app.undoLast();
  };

  return (
    <div className="space-y-6">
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
            {planDone ? '¡Plan completado!' : `Plan de reducción: día ${cycle.planDay} de ${cycle.totalDays}`}
          </p>
          <p className={`text-xs ${isDark ? 'text-emerald-500' : 'text-emerald-600'}`}>
            Tope de hoy: {target} {plural(target, 'cigarrillo', 'cigarrillos')}
            {target > 0 ? ` · espera cada ${formatInterval(day.intervalMin)}` : ''}
          </p>
          <p className={`text-xs ${isDark ? 'text-emerald-600' : 'text-emerald-600/80'}`}>
            Tu punto de partida: {day.baseline} al día
          </p>
          <div className="pt-1">
            <TextButton theme={theme} onClick={onEditPlan}>Cambiar plazo o día del plan</TextButton>
          </div>
        </div>
      </motion.div>

      {/* Estadísticas */}
      <div className="grid grid-cols-2 gap-4">
        <StatCard
          icon={<Wallet className="text-emerald-500" size={20} />}
          label="Ahorro hoy"
          value={formatUsd(latest.savings.vsHabitCents)}
          subs={[
            'Provisional, contra tu hábito',
            `Contra la meta: ${formatUsd(latest.savings.vsTargetCents)}`,
            `Total ahorrado: ${formatUsd(cycle.totalSavedCents)}`,
          ]}
          theme={theme}
        />
        <StatCard
          icon={<TrendingDown className="text-blue-500" size={20} />}
          label="Cigarrillos"
          value={`${smoked} / ${target}`}
          subs={[smoked <= target ? '✓ Dentro del tope' : '⚠ Tope superado']}
          theme={theme}
        />
      </div>

      {/* Coach IA */}
      <AnimatePresence>
        {coach && coach.kind !== 'daySummary' && <CoachCard coach={coach} theme={theme} />}
      </AnimatePresence>

      {/* Acción principal */}
      <ActionArea
        latest={latest}
        theme={theme}
        onSmoke={app.smoke}
        onSleep={app.goToSleep}
        onNewDay={app.wakeUp}
      />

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
    </div>
  );
}

// ── Pregunta de punto de partida (primera semana) ───────────

function PendingBaseCard({
  theme, pending, isToday, onAnswer,
}: {
  theme: Theme;
  pending: { smoked: number; baseline: number };
  isToday: boolean;
  onAnswer: (accepted: boolean) => void;
}) {
  const isDark = theme === 'dark';
  return (
    <InfoCard theme={theme} tone="blue">
      <div className="flex items-start gap-3">
        <Sprout size={20} className="shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold">
            {isToday ? 'Hoy' : 'Un día de esta semana'} fumaste {pending.smoked} y tu base era {pending.baseline}.
            ¿Tomamos {pending.smoked} como tu punto de partida?
          </p>
          <p className="text-xs opacity-80">
            Durante tus primeros {AJUSTE_DIAS} días ajustamos el plan a tu consumo real, sin regaños.
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => onAnswer(true)}
          className={`w-full py-3 rounded-xl font-semibold text-sm ${
            isDark ? 'bg-blue-300 text-blue-950' : 'bg-blue-700 text-white'
          }`}
        >
          Sí, es lo que suelo fumar
        </button>
        <button
          type="button"
          onClick={() => onAnswer(false)}
          className="w-full py-2 text-sm font-medium underline opacity-90"
        >
          No, fue un día fuera de lo normal
        </button>
      </div>
    </InfoCard>
  );
}

// ── Registro de un cigarrillo ───────────────────────────────

const LOG_STYLES: Record<
  'first' | 'controlled' | 'early' | 'over' | 'calibrating',
  { label: string; tag: string; icon: ReactNode; light: string; dark: string }
> = {
  first: {
    label: 'Primer cigarrillo', tag: '',
    icon: <Sun size={16} />,
    light: 'bg-blue-50 text-blue-500', dark: 'bg-blue-900/20 text-blue-400',
  },
  controlled: {
    label: 'Controlado', tag: '',
    icon: <CheckCircle2 size={16} />,
    light: 'bg-emerald-50 text-emerald-500', dark: 'bg-emerald-900/20 text-emerald-400',
  },
  early: {
    label: 'Adelantado', tag: 'Fallo',
    icon: <AlertCircle size={16} />,
    light: 'bg-red-50 text-red-500', dark: 'bg-red-900/20 text-red-400',
  },
  over: {
    label: 'Fuera del tope', tag: 'Fallo',
    icon: <AlertCircle size={16} />,
    light: 'bg-amber-50 text-amber-600', dark: 'bg-amber-900/20 text-amber-400',
  },
  calibrating: {
    label: 'Ajuste de hábito', tag: 'No cuenta como fallo',
    icon: <Sprout size={16} />,
    light: 'bg-blue-50 text-blue-500', dark: 'bg-blue-900/20 text-blue-400',
  },
};

function LogEntry({ log, theme }: { log: CigaretteLog; theme: Theme }) {
  const isDark = theme === 'dark';
  const style = LOG_STYLES[log.status === 'over' && log.calibrating ? 'calibrating' : log.status];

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
            {formatClock(log.timestamp)}
          </p>
        </div>
      </div>
      {style.tag && (
        <p className={`text-xs font-medium ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>{style.tag}</p>
      )}
    </motion.div>
  );
}
