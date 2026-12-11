import { Loader2, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import type { CoachState } from '../hooks/useSmokeFree';
import type { Theme } from '../types';

export function CoachCard({ coach, theme }: { coach: CoachState; theme: Theme }) {
  const isDark = theme === 'dark';
  return (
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
  );
}
