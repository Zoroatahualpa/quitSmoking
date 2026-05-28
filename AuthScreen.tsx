// src/screens/AuthScreen.tsx
// ============================================================
// PANTALLA DE AUTENTICACIÓN
// Maneja tanto el login como el registro con email + contraseña.
// Firebase Auth valida todo del lado del servidor.
// ============================================================

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mail, Lock, User, Cigarette, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { loginUser, registerUser } from '../lib/firebase';

interface AuthScreenProps {
  onSuccess: () => void;
  theme: 'light' | 'dark';
}

type AuthMode = 'login' | 'register';

export default function AuthScreen({ onSuccess, theme }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isDark = theme === 'dark';

  // Mapear códigos de error de Firebase a mensajes legibles en español
  const friendlyError = (code: string): string => {
    const map: Record<string, string> = {
      'auth/user-not-found': 'No existe una cuenta con ese email.',
      'auth/wrong-password': 'Contraseña incorrecta.',
      'auth/email-already-in-use': 'Ese email ya está registrado. Inicia sesión.',
      'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
      'auth/invalid-email': 'El formato del email no es válido.',
      'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.',
      'auth/network-request-failed': 'Sin conexión. Verifica tu internet.',
      'auth/invalid-credential': 'Email o contraseña incorrectos.',
    };
    return map[code] ?? 'Ocurrió un error. Intenta de nuevo.';
  };

  const handleSubmit = async () => {
    setError(null);

    if (!email.trim() || !password.trim()) {
      setError('Completa todos los campos.');
      return;
    }

    if (mode === 'register' && password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await loginUser(email.trim(), password);
      } else {
        await registerUser(email.trim(), password);
      }
      onSuccess();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      setError(friendlyError(code));
    } finally {
      setLoading(false);
    }
  };

  const inputClass = `w-full p-4 rounded-2xl border outline-none transition-all ${
    isDark
      ? 'bg-zinc-800 border-zinc-700 text-zinc-100 placeholder-zinc-500 focus:border-zinc-400'
      : 'bg-zinc-50 border-zinc-200 text-zinc-900 placeholder-zinc-400 focus:border-zinc-900'
  }`;

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-6"
      style={{ backgroundColor: isDark ? '#09090b' : '#fafafa' }}
    >
      <div className="w-full max-w-sm space-y-8">

        {/* Logo / Header */}
        <div className="text-center space-y-3">
          <div className={`w-16 h-16 rounded-3xl flex items-center justify-center mx-auto ${
            isDark ? 'bg-zinc-800' : 'bg-zinc-900'
          }`}>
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

        {/* Tabs Login / Registro */}
        <div
          className={`flex rounded-2xl p-1 ${isDark ? 'bg-zinc-800' : 'bg-zinc-100'}`}
        >
          {(['login', 'register'] as const).map((m) => (
            <button
              key={m}
              onClick={() => { setMode(m); setError(null); }}
              className={`flex-1 py-2.5 rounded-xl font-semibold text-sm transition-all ${
                mode === m
                  ? isDark
                    ? 'bg-zinc-100 text-zinc-900'
                    : 'bg-white text-zinc-900 shadow-sm'
                  : isDark
                    ? 'text-zinc-400'
                    : 'text-zinc-500'
              }`}
            >
              {m === 'login' ? 'Iniciar sesión' : 'Registrarse'}
            </button>
          ))}
        </div>

        {/* Formulario */}
        <AnimatePresence mode="wait">
          <motion.div
            key={mode}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-3"
          >
            {/* Email */}
            <div className="relative">
              <Mail
                size={16}
                className={`absolute left-4 top-1/2 -translate-y-1/2 ${
                  isDark ? 'text-zinc-500' : 'text-zinc-400'
                }`}
              />
              <input
                type="email"
                placeholder="Correo electrónico"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className={`${inputClass} pl-11`}
                autoComplete="email"
                inputMode="email"
              />
            </div>

            {/* Contraseña */}
            <div className="relative">
              <Lock
                size={16}
                className={`absolute left-4 top-1/2 -translate-y-1/2 ${
                  isDark ? 'text-zinc-500' : 'text-zinc-400'
                }`}
              />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Contraseña"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className={`${inputClass} pl-11 pr-12`}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className={`absolute right-4 top-1/2 -translate-y-1/2 ${
                  isDark ? 'text-zinc-500' : 'text-zinc-400'
                }`}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {/* Confirmar contraseña (solo en registro) */}
            {mode === 'register' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="relative overflow-hidden"
              >
                <Lock
                  size={16}
                  className={`absolute left-4 top-1/2 -translate-y-1/2 ${
                    isDark ? 'text-zinc-500' : 'text-zinc-400'
                  }`}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Confirmar contraseña"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className={`${inputClass} pl-11`}
                  autoComplete="new-password"
                />
              </motion.div>
            )}

            {/* Error */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`flex items-center gap-2 p-3 rounded-xl text-sm ${
                    isDark
                      ? 'bg-red-900/20 text-red-400 border border-red-800/30'
                      : 'bg-red-50 text-red-600 border border-red-100'
                  }`}
                >
                  <AlertCircle size={16} className="shrink-0" />
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Botón principal */}
            <button
              onClick={handleSubmit}
              disabled={loading}
              className={`w-full py-4 rounded-2xl font-semibold transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${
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

          </motion.div>
        </AnimatePresence>

        {/* Nota de privacidad */}
        <p className={`text-center text-xs ${isDark ? 'text-zinc-600' : 'text-zinc-400'}`}>
          Tu progreso se guarda de forma segura en la nube.{'\n'}
          Solo tú puedes ver tus datos.
        </p>
      </div>
    </div>
  );
}
