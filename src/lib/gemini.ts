// ============================================================
// "Coach IA": un mensaje corto después de cada registro.
// Si falta la clave o la IA falla, se muestra un mensaje local: la app no se rompe.
//
// CAMBIAR DE MODELO: edita VITE_GEMINI_MODEL en el .env y vuelve a compilar
// (los pasos están en el README). No hace falta tocar este archivo.
// ============================================================
import type { LogStatus } from '../types';

/** Modelo por defecto si no pones VITE_GEMINI_MODEL. Lista vigente: ai.google.dev/gemini-api/docs/models */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 12_000;
/** El nombre real nunca se envía a Google: va este marcador y se sustituye aquí. */
const NAME_MARKER = '{{nombre}}';

export interface MotivationContext {
  userName: string;
  daysInPlan: number;
  cigarettesToday: number;
  dailyTarget: number;
  totalSavings: number;
  progressPercent: number;
  moment: 'morning' | 'midday' | 'evening' | 'success' | 'struggle';
}

export function determineMoment(status: LogStatus, now: Date = new Date()): MotivationContext['moment'] {
  if (status === 'early' || status === 'over') return 'struggle';
  if (status === 'controlled') return 'success';
  const hour = now.getHours();
  if (hour < 11) return 'morning';
  if (hour < 17) return 'midday';
  return 'evening';
}

// ── Llamada a la API ─────────────────────────────────────────

type GeminiResult =
  | { ok: true; text: string }
  | { ok: false; status: number; message: string };

async function callGemini(
  apiKey: string,
  model: string,
  prompt: string,
  withThinking: boolean,
  signal: AbortSignal,
): Promise<GeminiResult> {
  const response = await fetch(`${API_BASE}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    signal,
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.85,
        topP: 0.9,
        // Este tope incluye los tokens de "razonamiento" de los modelos nuevos:
        // si es muy bajo, la respuesta puede llegar cortada o vacía.
        maxOutputTokens: 1024,
        ...(withThinking ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
      },
    }),
  });

  if (!response.ok) {
    let message = '';
    try {
      message = (await response.json())?.error?.message ?? '';
    } catch {
      /* respuesta sin JSON */
    }
    return { ok: false, status: response.status, message };
  }

  const data = await response.json();
  const parts: Array<{ text?: unknown; thought?: unknown }> =
    data?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .filter(p => typeof p?.text === 'string' && !p.thought)
    .map(p => p.text as string)
    .join(' ')
    .trim();
  return { ok: true, text };
}

function explainFailure(status: number, message: string, model: string): void {
  const reason =
    status === 404 ? `El modelo "${model}" no existe o ya no está disponible. Cambia VITE_GEMINI_MODEL.`
    : status === 429 ? 'Se alcanzó el límite de uso de la clave (cuota o ritmo de peticiones).'
    : status === 403 ? 'La clave no tiene permiso para usar este modelo.'
    : status === 400 && /api key/i.test(message) ? 'La clave VITE_GEMINI_API_KEY no es válida.'
    : 'La API respondió con un error.';
  console.warn(`[Coach IA] ${reason} (HTTP ${status}) ${message}`.trim());
}

let warnedNoKey = false;

export async function generateMotivationalMessage(context: MotivationContext): Promise<string> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey.includes('...')) {
    if (!warnedNoKey) {
      console.warn('[Coach IA] Falta VITE_GEMINI_API_KEY: se usan los mensajes locales.');
      warnedNoKey = true;
    }
    return getFallbackMessage(context);
  }

  const model = import.meta.env.VITE_GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const prompt = buildPrompt(context);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    let result = await callGemini(apiKey, model, prompt, true, controller.signal);
    // Algún modelo puede no aceptar el ajuste de razonamiento: reintenta sin él.
    if (!result.ok && result.status === 400 && /thinking/i.test(result.message)) {
      result = await callGemini(apiKey, model, prompt, false, controller.signal);
    }
    if (!result.ok) {
      explainFailure(result.status, result.message, model);
      return getFallbackMessage(context);
    }
    return cleanMessage(result.text, context.userName) || getFallbackMessage(context);
  } catch (error) {
    console.warn('[Coach IA] No se pudo conectar:', error);
    return getFallbackMessage(context);
  } finally {
    clearTimeout(timer);
  }
}

function cleanMessage(text: string, userName: string): string {
  return text
    .replace(/[*_`#]/g, '')
    .replace(/\{\{\s*nombre\s*\}\}/gi, () => userName)
    .replace(/^["“”']+|["“”']+$/g, '')
    .trim()
    .slice(0, 500);
}

// ── Prompt ───────────────────────────────────────────────────

function buildPrompt(ctx: MotivationContext): string {
  const momentDescriptions: Record<MotivationContext['moment'], string> = {
    morning: 'acaba de empezar el día y está a punto de registrar su primer cigarrillo',
    midday: 'está en la mitad del día controlando su consumo',
    evening: 'casi termina el día y ha mantenido su meta',
    success: 'acaba de esperar el tiempo completo antes de fumar (lo hizo con disciplina)',
    struggle: 'fumó antes de tiempo o superó su meta de hoy y necesita ánimo para no rendirse',
  };

  return `Eres un coach de salud empático y motivador especializado en ayudar a personas a dejar de fumar.
Tu tarea es generar UN SOLO mensaje motivacional corto (máximo 2 oraciones, máximo 80 palabras) en español.

CONTEXTO DEL USUARIO:
- Nombre: escribe exactamente el marcador ${NAME_MARKER} (se reemplaza después por su nombre real)
- Lleva ${ctx.daysInPlan} día(s) en el plan de reducción gradual
- Hoy ha fumado ${ctx.cigarettesToday} de ${ctx.dailyTarget} cigarrillos permitidos
- Ha ahorrado $${ctx.totalSavings.toFixed(2)} en total
- Progreso del plan: ${ctx.progressPercent}%
- Situación actual: ${momentDescriptions[ctx.moment]}

REGLAS DEL MENSAJE:
- Habla directamente al usuario e incluye el marcador ${NAME_MARKER} UNA vez
- Sé cálido, real y no genérico
- Menciona un detalle específico del contexto (días, ahorro, etc.)
- Si la situación es de dificultad: valida su esfuerzo SIN juzgar el desliz, recuérdale que puede seguir
- Si la situación es de éxito: celebra con energía genuina
- NO uses frases hechas como "¡Tú puedes!" o "¡Sigue adelante!"
- NO uses emojis
- NO menciones medicamentos ni tratamientos médicos
- Termina con una acción concreta pequeña (beber agua, respirar, dar un paseo corto)

Responde SOLO con el mensaje, sin comillas, sin explicaciones adicionales.`;
}

// ── Mensajes locales (sin internet o sin clave) ──────────────

function getFallbackMessage(ctx: MotivationContext): string {
  const { userName, moment, daysInPlan, totalSavings } = ctx;

  const messages: Record<MotivationContext['moment'], string[]> = {
    morning: [
      `Buen día, ${userName}. Llevas ${daysInPlan} días construyendo un cambio real. Empieza con un vaso de agua antes de pensar en el primer cigarrillo.`,
      `${userName}, hoy es otro día donde puedes elegir diferente. Cada hora que esperas es una victoria concreta.`,
    ],
    midday: [
      `Ya van varias horas de control hoy, ${userName}. Tómate 5 minutos de aire fresco antes de continuar.`,
      `${userName}, la parte más difícil del día ya pasó. Bebe agua y sigue con tu ritmo.`,
    ],
    evening: [
      `${userName}, casi llegas al final del día con tu meta. Has ahorrado $${totalSavings.toFixed(2)} en lo que llevas del plan. Cierra el día con una caminata corta.`,
      `El día casi termina y lo manejaste bien, ${userName}. Mañana tu cuerpo lo agradecerá un poco más.`,
    ],
    success: [
      `Lo esperaste, ${userName}. Eso no es un detalle menor, es exactamente el tipo de disciplina que cambia hábitos de verdad.`,
      `Esa espera que acaba de terminar, ${userName}, es el músculo que estás entrenando. Sigue hidratado.`,
    ],
    struggle: [
      `Un desliz no borra ${daysInPlan} días de esfuerzo, ${userName}. Lo que importa es lo que haces en los próximos 30 minutos. Respira, bebe agua.`,
      `${userName}, los patrones se rompen con consistencia, no con perfección. Ya sabes cuándo fue difícil, úsalo para planear mejor la próxima vez.`,
    ],
  };

  const options = messages[moment];
  return options[Math.floor(Math.random() * options.length)];
}
