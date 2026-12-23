// "Editar plan": cambiar el plazo y/o retroceder (o avanzar) el día del plan, con vista previa.
import { useState } from 'react';
import { Loader2 } from 'lucide-react';

import { formatDateLong, formatInterval, formatTerm } from '../lib/format';
import { PLAN_TERMS_MONTHS, planDayForTarget, previewPlan, totalPlanDays } from '../lib/plan';
import type { Theme } from '../types';
import { ModalShell, TextButton } from './ui';

interface Props {
  theme: Theme;
  /** Plazo actual, en meses. */
  currentMonths: number;
  /** Día del plan en el que estás hoy (1 = el primero). */
  currentPlanDay: number;
  /** Tope de hoy con el plan actual. */
  currentTarget: number;
  /** Consumo habitual vigente. */
  baseline: number;
  awakeMin: number;
  /** El día que se está viviendo (o el próximo, si estás durmiendo). */
  refDayKey: string;
  /** true si hay un día abierto: el cambio rige desde ahora, también hoy. */
  appliesNow: boolean;
  onSave: (monthsToQuit: number, planDay: number) => Promise<void>;
  onClose: () => void;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function EditPlanModal(props: Props) {
  const {
    theme, currentMonths, currentPlanDay, currentTarget, baseline, awakeMin, refDayKey, appliesNow, onSave, onClose,
  } = props;
  const isDark = theme === 'dark';

  const [months, setMonths] = useState(currentMonths);
  const [dayText, setDayText] = useState(String(currentPlanDay));
  const [saving, setSaving] = useState(false);

  const total = totalPlanDays(months);
  const day = Number(dayText.trim());
  const dayValid = dayText.trim() !== '' && Number.isInteger(day) && day >= 1 && day <= total;
  const changed = months !== currentMonths || day !== currentPlanDay;
  const preview = dayValid
    ? previewPlan({ baseline, monthsToQuit: months, planDay: day, refDayKey, awakeMin })
    : null;

  const terms: number[] = (PLAN_TERMS_MONTHS as readonly number[]).includes(currentMonths)
    ? [...PLAN_TERMS_MONTHS]
    : [...PLAN_TERMS_MONTHS, currentMonths].sort((a, b) => a - b);

  const save = async () => {
    if (!dayValid || !changed || saving) return;
    setSaving(true);
    await onSave(months, day);
    onClose();
  };

  const label = `text-xs font-bold uppercase ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`;
  const input = `w-full p-4 border rounded-2xl outline-none transition-colors ${
    isDark
      ? 'bg-zinc-800 border-zinc-700 text-zinc-100 focus:border-zinc-400'
      : 'bg-zinc-50 border-zinc-200 text-zinc-900 focus:border-zinc-900'
  }`;
  const muted = isDark ? 'text-zinc-400' : 'text-zinc-500';

  return (
    <ModalShell theme={theme} label="Editar plan">
      <div className="space-y-2">
        <h2 className={`text-xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>Editar plan</h2>
        <p className={`text-sm ${muted}`}>
          Cambia el plazo o el día del plan en el que estás. Los días que ya viviste no se modifican.
        </p>
      </div>

      <div className="space-y-1">
        <label htmlFor="plan-term" className={label}>Plazo para llegar a 0</label>
        <select
          id="plan-term"
          aria-label="Plazo para llegar a 0"
          value={months}
          onChange={e => setMonths(Number(e.target.value))}
          className={input}
        >
          {terms.map(m => (
            <option key={m} value={m}>{formatTerm(m)}</option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label htmlFor="plan-day" className={label}>Día del plan (de {total})</label>
        <input
          id="plan-day"
          type="text"
          inputMode="numeric"
          value={dayText}
          onChange={e => setDayText(e.target.value)}
          className={input}
        />
        <p className={`text-xs ${muted}`}>
          Hoy estás en el día {currentPlanDay}. Si retrocedes, tu tope sube; si avanzas, baja.
        </p>
        {currentTarget > 0 && (
          <div className="pt-1">
            <TextButton
              theme={theme}
              onClick={() => setDayText(String(planDayForTarget(baseline, months, currentTarget)))}
            >
              Mantener mi tope de hoy ({currentTarget})
            </TextButton>
          </div>
        )}
      </div>

      {!dayValid && (
        <p role="alert" className={`text-sm ${isDark ? 'text-red-400' : 'text-red-600'}`}>
          El día del plan debe ser un número entre 1 y {total}.
        </p>
      )}

      {preview && (
        <div
          className={`rounded-2xl p-4 text-sm space-y-1 border ${
            isDark ? 'bg-emerald-900/20 border-emerald-800/30 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <p className="font-semibold">
            {preview.target > 0
              ? `Con estos datos, tu tope de hoy sería ${preview.target} ${plural(preview.target, 'cigarrillo', 'cigarrillos')} y la espera, cada ${formatInterval(preview.intervalMin)}.`
              : 'Con estos datos, hoy sería un día libre de tabaco.'}
          </p>
          <p className="text-xs opacity-80">Hoy tu tope es {currentTarget}. Llegarías a 0 el {formatDateLong(preview.quitDateKey)}.</p>
        </div>
      )}

      <p className={`text-xs ${muted}`}>
        {appliesNow
          ? 'Se aplica desde ahora, también al día de hoy.'
          : 'Se aplicará desde tu próximo Desperté.'}
      </p>

      <div className="space-y-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={!dayValid || !changed || saving}
          className={`w-full py-4 rounded-2xl font-semibold transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed ${
            isDark ? 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200' : 'bg-zinc-900 text-white hover:bg-zinc-800'
          }`}
        >
          {saving ? <Loader2 size={18} className="animate-spin" /> : 'Guardar plan'}
        </button>
        <div className="flex justify-center">
          <TextButton theme={theme} onClick={onClose}>Cancelar</TextButton>
        </div>
      </div>
    </ModalShell>
  );
}

