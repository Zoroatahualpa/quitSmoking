// Piezas visuales compartidas.
import type { ReactNode } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import type { Theme } from '../types';

export function PrimaryButton({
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

export function StatCard({
  icon, label, value, subs, theme,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  subs?: string[];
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
      {subs?.map(line => (
        <p key={line} className={`text-xs mt-0.5 ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
          {line}
        </p>
      ))}
    </div>
  );
}

export function Splash({ theme, offline }: { theme: Theme; offline: boolean }) {
  const isDark = theme === 'dark';
  return (
    <div
      className="min-h-screen flex items-center justify-center px-6"
      style={{ backgroundColor: isDark ? '#09090b' : '#fafafa' }}
    >
      <div className="space-y-4 text-center">
        <Loader2 className={`animate-spin mx-auto ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`} size={32} />
        <p className="text-sm text-zinc-500">
          {offline ? 'Sin conexión. Se cargará cuando vuelva internet.' : 'Cargando SmokeFree...'}
        </p>
      </div>
    </div>
  );
}

export function MessageScreen({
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

/** Ventana emergente centrada sobre un fondo oscuro. */
export function ModalShell({
  theme, label, children,
}: {
  theme: Theme;
  label: string;
  children: ReactNode;
}) {
  const isDark = theme === 'dark';
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-black/60"
    >
      <div
        className="w-full max-w-sm rounded-3xl p-6 space-y-5 border shadow-xl max-h-[90vh] overflow-y-auto"
        style={{
          backgroundColor: isDark ? '#18181b' : '#ffffff',
          borderColor: isDark ? '#27272a' : '#e4e4e7',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Tarjeta de aviso con color según el tono. */
export function InfoCard({
  theme, tone, children,
}: {
  theme: Theme;
  tone: 'green' | 'amber' | 'blue';
  children: ReactNode;
}) {
  const isDark = theme === 'dark';
  const styles = {
    green: isDark ? 'bg-emerald-900/20 border-emerald-800/30 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800',
    amber: isDark ? 'bg-amber-900/20 border-amber-800/30 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800',
    blue: isDark ? 'bg-blue-900/20 border-blue-800/30 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-800',
  }[tone];
  return <div className={`rounded-2xl p-4 border text-sm space-y-3 ${styles}`}>{children}</div>;
}

/** Botón de texto pequeño para acciones secundarias. */
export function TextButton({
  theme, onClick, children, danger = false,
}: {
  theme: Theme;
  onClick: () => void;
  children: ReactNode;
  danger?: boolean;
}) {
  const isDark = theme === 'dark';
  const color = danger
    ? isDark ? 'text-zinc-400 hover:text-red-400' : 'text-zinc-500 hover:text-red-500'
    : isDark ? 'text-zinc-400 hover:text-zinc-100' : 'text-zinc-500 hover:text-zinc-900';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 text-sm font-medium transition-colors ${color}`}
    >
      {children}
    </button>
  );
}
