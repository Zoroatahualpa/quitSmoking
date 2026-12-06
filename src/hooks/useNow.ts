import { useEffect, useState } from 'react';

/** Hora actual en ms, refrescada cada `intervalMs`. Úsalo solo en componentes pequeños. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const id = window.setInterval(refresh, intervalMs);
    // Al volver de segundo plano, el WebView pudo pausar el reloj: se corrige al instante.
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [intervalMs]);
  return now;
}
