// Pantalla de acceso: iniciar sesión o crear cuenta con email y contraseña.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mail, Lock, Cigarette, Eye, EyeOff, AlertCircle } from 'lucide-react';

import { loginUser, registerUser } from '../lib/firebase';
import type { Theme } from '../types';

type AuthMode = 'login' | 'register';

const AUTH_ERRORS: Record<string, string> = {
  'auth/user-not-found': 'No existe una cuenta con ese email.',
  'auth/wrong-password': 'Contraseña incorrecta.',
  'auth/invalid-credential': 'Email o contraseña incorrectos.',
  'auth/email-already-in-use': 'Ese email ya está registrado. Inicia sesión.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/invalid-email': 'El formato del email no es válido.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.',
  'auth/network-request-failed': 'Sin conexión. Verifica tu internet.',
  'auth/user-disabled': 'Esta cuenta está deshabilitada.',
  'auth/operation-not-allowed':
    'El acceso con email y contraseña no está activado en Firebase (Authentication → Método de acceso).',
  'auth/invalid-api-key': 'La API key de Firebase no es válida. Revisa VITE_FIREBASE_API_KEY en el .env.',
};

export default function AuthScreen({ theme }: { theme: Theme }) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isDark = theme === 'dark';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError(null);
    if (!email.trim() || !password) {
      setError('Completa todos los campos.');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'login') await loginUser(email.trim(), password);
      else await registerUser(email.trim(), password);
      // Al entrar, App detecta la sesión y cambia de pantalla sola.
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      setError(AUTH_ERRORS[code] ?? `No se pudo completar la operación${code ? ` (${code})` : ''}.`);
    } finally {
      setLoading(false);
    }
  };

  const inputBase = `w-full p-4 rounded-2xl border outline-none transition-all ${
    isDark
      ? 'bg-zinc-800 border-zinc-700 text-zinc-100 placeholder-zinc-500 focus:border-zinc-400'
      : 'bg-zinc-50 border-zinc-200 text-zinc-900 placeholder-zinc-400 focus:border-zinc-900'
  }`;
  const iconColor = isDark ? 'text-zinc-500' : 'text-zinc-400';

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-6"
      style={{ backgroundColor: isDark ? '#09090b' : '#fafafa' }}
    >
      <div className="w-full max-w-sm space-y-8">
        {/* Logo */}
        <div className="text-center space-y-3">
          <div
            className={`w-16 h-16 rounded-3xl flex items-center justify-center mx-auto ${
              isDark ? 'bg-zinc-800' : 'bg-zinc-900'
            }`}
          >
            <Cigarette className="text-white" size={28} />
          </div>
          <div>
            <h1 className={`text-3xl font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
              SmokeFree
            </h1>
            <p className={`text-sm mt-1 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
              Tu plan personalizado para dejar el tabaco
            </p>
          </div>
        </div>

        {/* Pestañas */}
        <div className={`flex rounded-2xl p-1 ${isDark ? 'bg-zinc-800' : 'bg-zinc-100'}`}>
          {(['login', 'register'] as const).map(m => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={`flex-1 py-2.5 rounded-xl font-semibold text-sm transition-all ${
                mode === m
                  ? isDark ? 'bg-zinc-100 text-zinc-900' : 'bg-white text-zinc-900 shadow-sm'
                  : isDark ? 'text-zinc-400' : 'text-zinc-500'
              }`}
            >
              {m === 'login' ? 'Iniciar sesión' : 'Registrarse'}
            </button>
          ))}
        </div>

        {/* Formulario */}
        <AnimatePresence mode="wait">
          <motion.form
            key={mode}
            onSubmit={handleSubmit}
            noValidate
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-3"
          >
            <div className="relative">
              <Mail size={16} className={`absolute left-4 top-1/2 -translate-y-1/2 ${iconColor}`} />
              <input
                type="email"
                placeholder="Correo electrónico"
                aria-label="Correo electrónico"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className={`${inputBase} pl-11`}
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
              />
            </div>

            <div className="relative">
              <Lock size={16} className={`absolute left-4 top-1/2 -translate-y-1/2 ${iconColor}`} />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Contraseña"
                aria-label="Contraseña"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className={`${inputBase} pl-11 pr-12`}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className={`absolute right-4 top-1/2 -translate-y-1/2 ${iconColor}`}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {mode === 'register' && (
              <div className="relative">
                <Lock size={16} className={`absolute left-4 top-1/2 -translate-y-1/2 ${iconColor}`} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Confirmar contraseña"
                  aria-label="Confirmar contraseña"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className={`${inputBase} pl-11`}
                  autoComplete="new-password"
                />
              </div>
            )}

            <AnimatePresence>
              {error && (
                <motion.div
                  role="alert"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`flex items-start gap-2 p-3 rounded-xl text-sm ${
                    isDark
                      ? 'bg-red-900/20 text-red-400 border border-red-800/30'
                      : 'bg-red-50 text-red-600 border border-red-100'
                  }`}
                >
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-4 rounded-2xl font-semibold transition-all active:scale-95
                disabled:opacity-60 disabled:cursor-not-allowed
                flex items-center justify-center gap-2 ${
                isDark
                  ? 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
                  : 'bg-zinc-900 text-white hover:bg-zinc-800'
              }`}
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : mode === 'login' ? (
                'ENTRAR'
              ) : (
                'CREAR CUENTA'
              )}
            </button>
          </motion.form>
        </AnimatePresence>

        <p className={`text-center text-xs ${isDark ? 'text-zinc-600' : 'text-zinc-400'}`}>
          Tu progreso se guarda de forma segura en la nube.
          <br />
          Solo tú puedes ver tus datos.
        </p>
      </div>
    </div>
  );
}
