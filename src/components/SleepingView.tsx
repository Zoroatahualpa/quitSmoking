// Pantalla "Durmiendo": resumen del día que acaba de cerrar y vista previa del siguiente.
import { Cigarette, Moon, Sun, Target } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { formatClock, formatInterval, formatUsd } from '../lib/format';
import type { CycleView } from '../lib/cycle';
import type { CoachState } from '../hooks/useSmokeFree';
import type { Theme } from '../types';
import { CoachCard } from './CoachCard';
import { InfoCard, PrimaryButton, TextButton } from './ui';

interface Props {
  cycle: CycleView;
  theme: Theme;
  coach: CoachState | null;
  onWake: () => void;
  onSmoke: () => void;
  onEditPlan: () => void;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function SleepingView({ cycle, theme, coach, onWake, onSmoke, onEditPlan }: Props) {
  const isDark = theme === 'dark';
  const { latest, preview } = cycle;
  const card = {
    backgroundColor: isDark ? '#18181b' : '#ffffff',
    borderColor: isDark ? '#27272a' : '#f4f4f5',
  };
  const muted = isDark ? 'text-zinc-400' : 'text-zinc-500';
  const strong = isDark ? 'text-zinc-100' : 'text-zinc-900';

  return (
    <div className="space-y-6">
      {latest ? (
        <div className="rounded-3xl p-6 border shadow-sm space-y-4" style={card}>
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-full flex items-center justify-center ${
                isDark ? 'bg-indigo-900/30 text-indigo-300' : 'bg-indigo-50 text-indigo-500'
              }`}
            >
              <Moon size={22} />
            </div>
            <div>
              <h2 className={`text-lg font-bold ${strong}`}>Día cerrado</h2>
              <p className={`text-xs ${muted}`}>
                {latest.closedBy === 'button' && latest.sleepStartAt !== null
                  ? `Te fuiste a dormir a las ${formatClock(latest.sleepStartAt)}.`
                  : latest.sleepStartAt !== null
                    ? `Parece que te fuiste a dormir: sin actividad desde las ${formatClock(latest.sleepStartAt)}.`
                    : ''}
              </p>
            </div>
          </div>

          {latest.closedBy === 'inferred' && (
            <p className={`text-xs ${muted}`}>
              Si no es así, registra un cigarrillo y reabrimos el día.
            </p>
          )}

          <div className="space-y-1">
            <p className={`text-2xl font-bold ${strong}`}>
              {latest.smoked} de {latest.day.target}
              <span className={`text-sm font-medium ml-2 ${muted}`}>
                {plural(latest.day.target, 'cigarrillo permitido', 'cigarrillos permitidos')}
              </span>
            </p>
            {latest.day.earlyCount > 0 && (
              <p className={`text-sm ${isDark ? 'text-red-400' : 'text-red-500'}`}>
                {latest.day.earlyCount} {plural(latest.day.earlyCount, 'adelantado', 'adelantados')}
              </p>
            )}
            {latest.day.overCount > 0 && (
              <p className={`text-sm font-semibold ${isDark ? 'text-red-400' : 'text-red-500'}`}>
                Superaste el tope por {latest.day.overCount}
              </p>
            )}
            {latest.day.calibratingCount > 0 && (
              <p className={`text-xs ${muted}`}>
                {latest.day.calibratingCount} de ajuste de hábito (no cuenta como fallo).
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2">
            {[
              ['Contra tu meta', formatUsd(latest.savings.vsTargetCents)],
              ['Contra tu hábito', formatUsd(latest.savings.vsHabitCents)],
              ['Total ahorrado', formatUsd(cycle.totalSavedCents)],
            ].map(([label, value]) => (
              <div
                key={label}
                className={`rounded-xl p-3 text-center ${isDark ? 'bg-zinc-800' : 'bg-zinc-50'}`}
              >
                <p className={`text-[10px] uppercase tracking-wider font-bold ${muted}`}>{label}</p>
                <p className={`text-base font-bold mt-1 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                  {value}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-3xl p-6 border shadow-sm" style={card}>
          <h2 className={`text-lg font-bold ${strong}`}>Cuando despiertes, pulsa Desperté</h2>
          <p className={`text-sm mt-1 ${muted}`}>
            Tu día empieza ahí y termina cuando te vas a dormir.
          </p>
        </div>
      )}

      <AnimatePresence>
        {coach && coach.kind === 'daySummary' && <CoachCard coach={coach} theme={theme} />}
      </AnimatePresence>

      <InfoCard theme={theme} tone="green">
        <div className="flex items-center gap-3">
          <Target className="text-emerald-500 shrink-0" size={20} />
          <div>
            <p className="font-semibold">Tu próximo día: día {preview.planDay} de {cycle.totalDays}</p>
            <p className="text-xs opacity-80">
              {preview.target > 0
                ? `Meta: ${preview.target} ${plural(preview.target, 'cigarrillo', 'cigarrillos')} · espera cada ${formatInterval(preview.intervalMin)}`
                : 'Meta: 0 cigarrillos. Día libre de tabaco.'}
            </p>
            <div className="pt-1">
              <TextButton theme={theme} onClick={onEditPlan}>Cambiar plazo o día del plan</TextButton>
            </div>
          </div>
        </div>
      </InfoCard>

      <div className="space-y-3">
        <PrimaryButton theme={theme} onClick={onWake}>
          <Sun size={20} /> DESPERTÉ
        </PrimaryButton>
        <div className="flex justify-center">
          <TextButton theme={theme} onClick={onSmoke} danger>
            <Cigarette size={15} /> Registrar un cigarrillo
          </TextButton>
        </div>
      </div>
    </div>
  );
}
