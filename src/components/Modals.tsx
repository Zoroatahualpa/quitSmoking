// Ventanas emergentes: pausa al superar el tope, "¿Te acabas de despertar?" y ayuda de batería.
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { AndroidSettings, NativeSettings } from 'capacitor-native-settings';

import { useNow } from '../hooks/useNow';
import type { CoachState, PauseState } from '../hooks/useSmokeFree';
import { PAUSE_SECONDS } from '../lib/plan';
import type { Theme } from '../types';
import { ModalShell, PrimaryButton, TextButton } from './ui';

export function PauseModal({
  theme, pause, coach, onWait, onConfirm,
}: {
  theme: Theme;
  pause: PauseState;
  coach: CoachState | null;
  onWait: () => void;
  onConfirm: () => void;
}) {
  const isDark = theme === 'dark';
  const now = useNow(1000);
  const left = Math.max(0, PAUSE_SECONDS - Math.floor((now - pause.openedAt) / 1000));

  return (
    <ModalShell theme={theme} label="Pausa de un minuto">
      <div className="text-center space-y-2">
        <h2 className={`text-xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
          Haz una pausa de un minuto
        </h2>
        <div className={`text-6xl font-mono font-bold ${left > 0 ? (isDark ? 'text-zinc-100' : 'text-zinc-900') : 'text-emerald-500'}`}>
          {left}
        </div>
        <p className={`text-xs ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
          {left > 0 ? 'Respira y dale unos minutos al antojo.' : 'Ya pasó el minuto. Tú decides.'}
        </p>
      </div>

      <div className={`rounded-2xl p-4 text-sm leading-relaxed ${isDark ? 'bg-zinc-800 text-zinc-300' : 'bg-zinc-50 text-zinc-700'}`}>
        {!coach || coach.loading ? (
          <div className="flex items-center gap-2">
            <Loader2 size={14} className="animate-spin text-zinc-400" />
            <span className="italic text-zinc-400">Tu Coach está preparando un mensaje...</span>
          </div>
        ) : (
          coach.text
        )}
      </div>

      <div className="space-y-2">
        <PrimaryButton theme={theme} onClick={onWait}>Esperar</PrimaryButton>
        <div className="flex justify-center">
          <TextButton theme={theme} onClick={onConfirm} danger>Registrar de todos modos</TextButton>
        </div>
      </div>
    </ModalShell>
  );
}

export function WakeQuestionModal({
  theme, onYes, onNo, onCancel,
}: {
  theme: Theme;
  onYes: () => void;
  onNo: () => void;
  onCancel: () => void;
}) {
  const isDark = theme === 'dark';
  return (
    <ModalShell theme={theme} label="¿Te acabas de despertar?">
      <div className="space-y-2">
        <h2 className={`text-xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
          ¿Te acabas de despertar?
        </h2>
        <p className={`text-sm ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
          Tu día estaba cerrado. Si acabas de despertar, empezamos un día nuevo con este cigarrillo.
          Si seguías despierto, lo sumamos al día anterior.
        </p>
      </div>
      <div className="space-y-2">
        <PrimaryButton theme={theme} onClick={onYes}>Sí, me acabo de despertar</PrimaryButton>
        <button
          type="button"
          onClick={onNo}
          className={`w-full py-4 rounded-2xl font-semibold transition-all active:scale-95 ${
            isDark ? 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700' : 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
          }`}
        >
          No, seguía despierto
        </button>
        <div className="flex justify-center pt-1">
          <TextButton theme={theme} onClick={onCancel}>Cancelar</TextButton>
        </div>
      </div>
    </ModalShell>
  );
}

/** Abre una pantalla de ajustes de Android. Si falla (o no es Android) no hace nada. */
async function openAndroidSettings(option: AndroidSettings): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NativeSettings.openAndroid({ option });
  } catch (error) {
    console.warn('[Ajustes] No se pudo abrir la pantalla de ajustes:', error);
  }
}

export function BatteryHelpModal({ theme, onClose }: { theme: Theme; onClose: () => void }) {
  const isDark = theme === 'dark';
  const text = isDark ? 'text-zinc-300' : 'text-zinc-700';
  return (
    <ModalShell theme={theme} label="Para que lleguen los avisos">
      <div className="space-y-3">
        <h2 className={`text-xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
          Para que lleguen los avisos
        </h2>
        <p className={`text-sm ${text}`}>
          Algunos teléfonos (Xiaomi, Huawei, Samsung, OPPO…) frenan las apps cerradas para ahorrar batería
          y el aviso de fin de espera puede no llegar. Haz esto una vez:
        </p>
        <ol className={`text-sm space-y-2 list-decimal pl-5 ${text}`}>
          <li>Toca <b>Abrir ajustes de la app</b>.</li>
          <li>En <b>Batería</b> o <b>Ahorro de batería</b>, elige <b>Sin restricciones</b>.</li>
          <li>Activa el <b>Inicio automático</b> de SmokeFree (en Xiaomi está en Permisos de la app).</li>
          <li>Comprueba que las <b>Notificaciones</b> de SmokeFree estén permitidas.</li>
        </ol>
        <p className={`text-xs ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
          Los nombres cambian según la marca y la versión. Tras actualizar el sistema, vuelve a revisarlo.
        </p>
      </div>
      <div className="space-y-2">
        <PrimaryButton theme={theme} onClick={() => void openAndroidSettings(AndroidSettings.ApplicationDetails)}>
          Abrir ajustes de la app
        </PrimaryButton>
        <button
          type="button"
          onClick={() => void openAndroidSettings(AndroidSettings.BatteryOptimization)}
          className={`w-full py-3 rounded-2xl font-medium text-sm ${
            isDark ? 'bg-zinc-800 text-zinc-100' : 'bg-zinc-100 text-zinc-900'
          }`}
        >
          Abrir optimización de batería
        </button>
        <div className="flex justify-center pt-1">
          <TextButton theme={theme} onClick={onClose}>Cerrar</TextButton>
        </div>
      </div>
    </ModalShell>
  );
}

const BATTERY_TIP_KEY = 'sf_battery_tip';

/** Aviso (descartable) que lleva a la ayuda de batería. Solo aparece dentro de la app Android. */
export function BatteryTip({ theme }: { theme: Theme }) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(BATTERY_TIP_KEY) === 'done';
    } catch {
      return false;
    }
  });
  const [open, setOpen] = useState(false);
  const isDark = theme === 'dark';

  if (!Capacitor.isNativePlatform() || dismissed) return null;

  const finish = () => {
    try {
      localStorage.setItem(BATTERY_TIP_KEY, 'done');
    } catch {
      /* sin almacenamiento: volverá a aparecer */
    }
    setDismissed(true);
    setOpen(false);
  };

  return (
    <>
      <div className={`rounded-2xl p-4 border text-sm space-y-3 ${
        isDark ? 'bg-amber-900/20 border-amber-800/30 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
      }`}>
        <p>
          <b>Para que el aviso llegue con la app cerrada</b>, revisa la batería de SmokeFree.
          En algunas marcas hace falta.
        </p>
        <div className="flex gap-4">
          <button type="button" onClick={() => setOpen(true)} className="font-semibold underline">
            Ver cómo
          </button>
          <button type="button" onClick={finish} className="opacity-80">
            Ya lo hice
          </button>
        </div>
      </div>
      {open && <BatteryHelpModal theme={theme} onClose={() => setOpen(false)} />}
    </>
  );
}
