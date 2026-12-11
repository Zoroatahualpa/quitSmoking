// Cuenta atrás y botones del día abierto. Es el único componente que se actualiza cada segundo.
import { Cigarette, Moon, Sun } from 'lucide-react';
import { useNow } from '../hooks/useNow';
import { formatClock, formatDuration, formatInterval } from '../lib/format';
import type { LatestDayView } from '../lib/cycle';
import type { Theme } from '../types';
import { PrimaryButton, TextButton } from './ui';

interface Props {
  latest: LatestDayView;
  theme: Theme;
  onSmoke: () => void;
  onSleep: () => void;
  onNewDay: () => void;
}

export function ActionArea({ latest, theme, onSmoke, onSleep, onNewDay }: Props) {
  const isDark = theme === 'dark';
  const now = useNow(1000);
  const { day, smoked, nextAt, expectedSleepAt } = latest;
  const target = day.target;

  // done = ya no hay cigarrillos del tope hoy · first = aún no fumó hoy · waiting / ready = cuenta atrás
  const mode: 'first' | 'waiting' | 'ready' | 'done' =
    target <= 0 || smoked >= target ? 'done'
    : smoked === 0 ? 'first'
    : nextAt !== null && now < nextAt ? 'waiting'
    : 'ready';

  const subtle = isDark ? 'text-zinc-500' : 'text-zinc-400';
  const plainClock = isDark ? 'text-zinc-100' : 'text-zinc-900';
  const eyebrow = (text: string) => (
    <p className={`text-xs font-bold uppercase tracking-widest ${subtle}`}>{text}</p>
  );
  const bigClock = (text: string, className: string) => (
    <div className={`text-5xl font-mono font-bold tracking-tighter ${className}`}>{text}</div>
  );

  const confirmSleep = () => {
    if (window.confirm('¿Cerrar el día y marcar que te vas a dormir?')) onSleep();
  };
  const confirmNewDay = () => {
    if (window.confirm('¿Empezar un día nuevo? Esto cierra el día actual.')) onNewDay();
  };

  const noMoreToday = nextAt !== null && nextAt >= expectedSleepAt;

  return (
    <div
      className="rounded-3xl p-8 shadow-sm border flex flex-col items-center text-center space-y-6"
      style={{
        backgroundColor: isDark ? '#18181b' : '#ffffff',
        borderColor: isDark ? '#27272a' : '#f4f4f5',
      }}
    >
      {mode === 'first' && (
        <div className="space-y-2">
          {eyebrow('Sin fumar desde que despertaste')}
          {bigClock(formatDuration(now - day.wakeUpAt), plainClock)}
          <p className={`text-xs ${subtle}`}>
            Espera del día: cada {formatInterval(day.intervalMin)}. La cuenta empieza con tu primer cigarrillo.
          </p>
        </div>
      )}
      {mode === 'waiting' && nextAt !== null && (
        <div className="space-y-2">
          {eyebrow('Tiempo para el próximo')}
          {bigClock(formatDuration(nextAt - now), plainClock)}
          <p className={`text-xs ${subtle}`}>
            Programado: {formatClock(nextAt)} · cada {formatInterval(day.intervalMin)}
          </p>
          {noMoreToday && (
            <p className={`text-xs ${subtle}`}>Hoy ya no hay más cigarrillos previstos.</p>
          )}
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
            ? 'Hoy tu meta es 0 cigarrillos: día libre de tabaco.'
            : `Meta del día completa: usaste ${smoked === 1 ? 'el cigarrillo' : `los ${target} cigarrillos`} de hoy. Si fumas otro, regístralo igual: habrá una pausa de un minuto y tu progreso real queda guardado.`}
        </p>
      )}

      <div className="w-full space-y-3">
        {(mode === 'first' || mode === 'ready') && (
          <PrimaryButton theme={theme} onClick={onSmoke}>
            <Cigarette size={20} />
            {mode === 'first' ? 'PRIMER CIGARRILLO' : 'FUMÉ'}
          </PrimaryButton>
        )}
        {(mode === 'waiting' || mode === 'done') && (
          <button
            type="button"
            onClick={onSmoke}
            className={`w-full py-3 font-medium transition-colors text-sm ${
              isDark ? 'text-zinc-400 hover:text-red-400' : 'text-zinc-500 hover:text-red-500'
            }`}
          >
            {mode === 'waiting' ? 'No pude esperar (fumé antes)' : 'Fumé (fuera de la meta)'}
          </button>
        )}
      </div>

      <div className="w-full pt-4 border-t flex items-center justify-around"
        style={{ borderColor: isDark ? '#27272a' : '#f4f4f5' }}>
        <TextButton theme={theme} onClick={confirmSleep}>
          <Moon size={15} /> Me voy a dormir
        </TextButton>
        <TextButton theme={theme} onClick={confirmNewDay}>
          <Sun size={15} /> Día nuevo (Desperté)
        </TextButton>
      </div>
    </div>
  );
}
