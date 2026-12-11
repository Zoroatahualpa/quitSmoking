// Configuración inicial del plan en 4 pasos, con validación en cada paso.
import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronRight, Loader2, Moon, Sun, AlertCircle } from 'lucide-react';

import { LIMITS, scheduleError } from '../lib/plan';
import type { Theme, UserData } from '../types';

interface Form {
  name: string;
  perDay: string;
  price: string;
  perPack: string;
  wake: string;
  sleep: string;
  months: number;
}

/** Acepta "5,50" y "5.50". Vacío o inválido → NaN. */
function toNumber(text: string): number {
  const clean = text.trim().replace(',', '.');
  return clean === '' ? NaN : Number(clean);
}

const inRange = (n: number, min: number, max: number, integer: boolean) =>
  Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n));

function validateStep(step: number, f: Form): string | null {
  if (step === 1 && !f.name.trim()) return 'Escribe tu nombre.';
  if (step === 2) {
    const { cigarettesPerDay: day, cigarettesPerPack: pack, packPrice: price } = LIMITS;
    if (!inRange(toNumber(f.perDay), day.min, day.max, true)) {
      return `Los cigarrillos por día deben ser un número entero entre ${day.min} y ${day.max}.`;
    }
    if (!inRange(toNumber(f.price), price.min, price.max, false)) {
      return 'El precio del paquete debe ser mayor que 0.';
    }
    if (!inRange(toNumber(f.perPack), pack.min, pack.max, true)) {
      return `Los cigarrillos por paquete deben ser un número entero entre ${pack.min} y ${pack.max}.`;
    }
  }
  if (step === 3) return scheduleError(f.wake, f.sleep);
  return null;
}

interface Props {
  theme: Theme;
  defaultName: string;
  onComplete: (data: UserData) => Promise<void>;
}

export default function Onboarding({ theme, defaultName, onComplete }: Props) {
  const isDark = theme === 'dark';
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Form>({
    name: defaultName,
    perDay: '20',
    price: '5',
    perPack: '20',
    wake: '07:00',
    sleep: '23:00',
    months: 6,
  });

  const update = (patch: Partial<Form>) => {
    setForm(f => ({ ...f, ...patch }));
    setError(null);
  };

  const next = async () => {
    const problem = validateStep(step, form);
    if (problem) {
      setError(problem);
      return;
    }
    if (step < 4) {
      setStep(step + 1);
      return;
    }
    setSaving(true);
    await onComplete({
      name: form.name.trim().slice(0, LIMITS.nameMax),
      cigarettesPerDay: toNumber(form.perDay),
      packPrice: toNumber(form.price),
      cigarettesPerPack: toNumber(form.perPack),
      sleepTime: form.sleep,
      wakeTime: form.wake,
      monthsToQuit: form.months,
    });
    setSaving(false); // solo se ve si falló: si salió bien esta pantalla ya se cerró
  };

  const label = `text-xs font-bold uppercase ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`;
  const input = `w-full p-4 border rounded-2xl outline-none transition-colors ${
    isDark
      ? 'bg-zinc-800 border-zinc-700 text-zinc-100 focus:border-zinc-400'
      : 'bg-zinc-50 border-zinc-200 text-zinc-900 focus:border-zinc-900'
  }`;
  const title = `text-3xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`;
  const subtitle = `mt-1 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`;
  const slide = {
    initial: { opacity: 0, x: 20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 },
    className: 'space-y-6',
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: isDark ? '#09090b' : '#ffffff' }}
    >
      <div className="p-6 flex-1 max-w-md mx-auto w-full flex flex-col justify-center space-y-8">
        <div className="space-y-2">
          <div className="flex gap-1">
            {[1, 2, 3, 4].map(i => (
              <div
                key={i}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  i <= step
                    ? isDark ? 'bg-zinc-100' : 'bg-zinc-900'
                    : isDark ? 'bg-zinc-800' : 'bg-zinc-100'
                }`}
              />
            ))}
          </div>
          <p className={`${label} tracking-widest`}>Paso {step} de 4</p>
        </div>

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div key="s1" {...slide}>
              <div>
                <h2 className={title}>¡Bienvenido!</h2>
                <p className={subtitle}>Empecemos con tu plan personalizado.</p>
              </div>
              <div className="space-y-1">
                <label htmlFor="ob-name" className={label}>Tu nombre</label>
                <input
                  id="ob-name"
                  type="text"
                  maxLength={LIMITS.nameMax}
                  value={form.name}
                  onChange={e => update({ name: e.target.value })}
                  placeholder="Ej. Juan"
                  className={input}
                />
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div key="s2" {...slide}>
              <div>
                <h2 className={title}>Tus hábitos</h2>
                <p className={subtitle}>Cuéntanos sobre tu consumo actual.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label htmlFor="ob-perday" className={label}>Cigarrillos/día</label>
                  <input
                    id="ob-perday"
                    type="text"
                    inputMode="numeric"
                    value={form.perDay}
                    onChange={e => update({ perDay: e.target.value })}
                    className={input}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-price" className={label}>Precio paquete ($)</label>
                  <input
                    id="ob-price"
                    type="text"
                    inputMode="decimal"
                    value={form.price}
                    onChange={e => update({ price: e.target.value })}
                    className={input}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="ob-perpack" className={label}>Cigarrillos por paquete</label>
                <input
                  id="ob-perpack"
                  type="text"
                  inputMode="numeric"
                  value={form.perPack}
                  onChange={e => update({ perPack: e.target.value })}
                  className={input}
                />
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div key="s3" {...slide}>
              <div>
                <h2 className={title}>Tus horarios</h2>
                <p className={subtitle}>Para estimar cuántas horas duermes. Después la app aprende de tus noches reales.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label htmlFor="ob-wake" className={`${label} flex items-center gap-1`}>
                    <Sun size={12} /> Despertar
                  </label>
                  <input
                    id="ob-wake"
                    type="time"
                    value={form.wake}
                    onChange={e => update({ wake: e.target.value })}
                    className={input}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-sleep" className={`${label} flex items-center gap-1`}>
                    <Moon size={12} /> Dormir
                  </label>
                  <input
                    id="ob-sleep"
                    type="time"
                    value={form.sleep}
                    onChange={e => update({ sleep: e.target.value })}
                    className={input}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div key="s4" {...slide}>
              <div>
                <h2 className={title}>Tu meta</h2>
                <p className={subtitle}>¿En cuánto tiempo quieres dejar de fumar?</p>
              </div>
              <select
                aria-label="Plazo para dejar de fumar"
                value={form.months}
                onChange={e => update({ months: Number(e.target.value) })}
                className={input}
              >
                <option value={1}>1 mes (Intenso)</option>
                <option value={3}>3 meses (Recomendado)</option>
                <option value={6}>6 meses (Gradual)</option>
                <option value={12}>12 meses (Largo plazo)</option>
              </select>
              <div
                className={`p-4 rounded-2xl border ${
                  isDark ? 'bg-emerald-900/20 border-emerald-800/30' : 'bg-emerald-50 border-emerald-100'
                }`}
              >
                <p className={`text-sm font-medium ${isDark ? 'text-emerald-400' : 'text-emerald-800'}`}>
                  ¡Un paso hacia una vida más saludable!
                </p>
                <p className={`text-xs mt-1 ${isDark ? 'text-emerald-500' : 'text-emerald-600'}`}>
                  De {form.perDay || '?'} cig/día a 0 en {form.months} {form.months > 1 ? 'meses' : 'mes'}.
                </p>
                <p className={`text-xs mt-2 ${isDark ? 'text-emerald-500' : 'text-emerald-600'}`}>
                  Durante tus primeros 7 días registramos tu consumo real. Si fumas más de lo que indicaste,
                  ajustamos tu plan desde ahí, sin regaños.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <div
            role="alert"
            className={`flex items-start gap-2 p-3 rounded-xl text-sm ${
              isDark
                ? 'bg-red-900/20 text-red-400 border border-red-800/30'
                : 'bg-red-50 text-red-600 border border-red-100'
            }`}
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            {error}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          {step > 1 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setError(null);
                setStep(s => s - 1);
              }}
              className={`flex-1 py-4 rounded-2xl font-semibold transition-all disabled:opacity-50 ${
                isDark
                  ? 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                  : 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
              }`}
            >
              Atrás
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={next}
            className={`flex-[2] py-4 rounded-2xl font-semibold transition-all disabled:opacity-60 flex items-center justify-center gap-2 ${
              isDark
                ? 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
                : 'bg-zinc-900 text-white hover:bg-zinc-800'
            }`}
          >
            {saving ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <>
                {step === 4 ? 'EMPEZAR AHORA' : 'Siguiente'}
                <ChevronRight size={18} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
