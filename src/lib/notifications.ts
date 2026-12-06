// ============================================================
// Aviso cuando termina la espera, incluso con la app cerrada.
// Solo funciona dentro de la app Android; en el navegador no hace nada.
// Todo va en try/catch: si algo falla, la app sigue funcionando sin avisos.
// ============================================================
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const NOTIFICATION_ID = 1001;
const CHANNEL_ID = 'timer';

let channelReady = false;

const isNative = () => Capacitor.isNativePlatform();

async function ensureChannel(): Promise<void> {
  if (channelReady) return;
  await LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: 'Temporizador',
    description: 'Avisa cuando termina el tiempo de espera',
    importance: 4,
  });
  channelReady = true;
}

/** Pide permiso (Android 13+ muestra un cuadro). Devuelve true si quedó concedido. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    let status = await LocalNotifications.checkPermissions();
    if (status.display === 'prompt' || status.display === 'prompt-with-rationale') {
      status = await LocalNotifications.requestPermissions();
    }
    if (status.display !== 'granted') return false;
    await ensureChannel();
    return true;
  } catch (error) {
    console.warn('[Avisos] No se pudo pedir el permiso:', error);
    return false;
  }
}

export async function cancelTimerNotification(): Promise<void> {
  if (!isNative()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: NOTIFICATION_ID }] });
  } catch (error) {
    console.warn('[Avisos] No se pudo cancelar:', error);
  }
}

/** Programa (o reprograma) el aviso para la hora `at` (ms). */
export async function scheduleTimerNotification(at: number, body: string): Promise<void> {
  if (!isNative()) return;
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display !== 'granted') return;
    await ensureChannel();
    await LocalNotifications.cancel({ notifications: [{ id: NOTIFICATION_ID }] });
    if (at - Date.now() < 1500) return; // el plugin rechaza horas ya pasadas
    await LocalNotifications.schedule({
      notifications: [
        {
          id: NOTIFICATION_ID,
          title: 'SmokeFree',
          body,
          channelId: CHANNEL_ID,
          schedule: { at: new Date(at), allowWhileIdle: true },
        },
      ],
    });
  } catch (error) {
    console.warn('[Avisos] No se pudo programar:', error);
  }
}
