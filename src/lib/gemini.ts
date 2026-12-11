// ============================================================
// "Coach IA": mensajes cortos del Coach (después de un cigarrillo, al pasarse del tope y al cerrar el día).
// Si falta la clave o la IA falla, se muestra un mensaje local: la app no se rompe.
//
// CAMBIAR DE MODELO: edita VITE_GEMINI_MODEL en el .env y vuelve a compilar
// (los pasos están en el README). No hace falta tocar este archivo.
//
// A Google solo viajan CIFRAS y un marcador {{nombre}}: nunca el nombre real.
// ============================================================
import type { LogStatus } from '../types';
import { formatInterval, formatUsd } from './format';

/** Modelo por defecto si no pones VITE_GEMINI_MODEL. Lista vigente: ai.google.dev/gemini-api/docs/models */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 12_000;
/** El nombre real nunca se envía a Google: va este marcador y se sustituye aquí. */
const NAME_MARKER = '{{nombre}}';

export type CoachMoment =
  | 'morning' | 'midday' | 'evening'   // primer cigarrillo del día, según la hora
  | 'success'                          // esperó el tiempo completo
  | 'struggle'                         // fumó antes de tiempo
  | 'over'                             // superó el tope del día (mensaje firme)
  | 'calibrating'                      // fumó más de lo que declaró en la primera semana
  | 'daySummary';                      // al pulsar "Me voy a dormir"

export interface MotivationContext {
  userName: string;
  moment: CoachMoment;
  daysInPlan: number;
  progressPercent: number;
  /** Cigarrillos de hoy, contando el que se acaba de registrar. */
  cigarettesToday: number;
  dailyTarget: number;
  /** Espera fija del día, en minutos. */
  intervalMin: number;
  /** Ahorro acumulado contra el hábito de los días cerrados, en centavos de USD. */
  totalSavedCents: number;
  /** over: cuántos cigarrillos por encima del tope. */
  overBy?: number;
  /** calibrating: el punto de partida que se propondría (lo que fumó hoy). */
  newBase?: number;
  /** daySummary */
  savedVsTargetCents?: number;
  savedVsHabitCents?: number;
  failures?: number;
  nextTarget?: number;
  nextIntervalMin?: number;
}

export function determineMoment(
  status: LogStatus,
  calibrating = false,
  now: Date = new Date(),
): CoachMoment {
  if (calibrating) return 'calibrating';
  if (status === 'over') return 'over';
  if (status === 'early') return 'struggle';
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
    .slice(0, 600);
}

// ── Prompt ───────────────────────────────────────────────────

const COMMON_RULES = `- Escribe en español, sin emojis, sin comillas y sin mencionar medicamentos ni tratamientos médicos
- Nunca insultes, humilles ni juzgues a la persona
- Responde SOLO con el mensaje, sin explicaciones adicionales`;

export function buildPrompt(ctx: MotivationContext): string {
  switch (ctx.moment) {
    case 'over':
      return `Eres un coach de salud firme pero respetuoso que ayuda a reducir el consumo de tabaco.
La persona acaba de superar su tope diario. Escribe UN SOLO mensaje de máximo 3 frases.

DATOS:
- Nombre: escribe exactamente el marcador ${NAME_MARKER} (se reemplaza después por su nombre real)
- Hoy lleva ${ctx.cigarettesToday} cigarrillos con un tope de ${ctx.dailyTarget} (${ctx.overBy ?? ctx.cigarettesToday - ctx.dailyTarget} de más)
- La espera del día entre cigarrillos es de ${formatInterval(ctx.intervalMin)}
- Va por el día ${ctx.daysInPlan} del plan

REGLAS:
- Sé firme y específico: menciona las cifras del día
- Da UNA acción concreta para el próximo antojo (beber agua, respirar hondo, caminar cinco minutos)
- Incluye una frase para no abandonar el plan: un exceso no borra lo avanzado
- Incluye el marcador ${NAME_MARKER} UNA vez
${COMMON_RULES}`;

    case 'calibrating':
      return `Eres un coach de salud cálido que ayuda a reducir el consumo de tabaco.
La persona está en su primera semana y registró más cigarrillos de los que había declarado. Está siendo sincera.
Escribe UN SOLO mensaje de reconocimiento, máximo 3 frases.

DATOS:
- Nombre: escribe exactamente el marcador ${NAME_MARKER} (se reemplaza después por su nombre real)
- Hoy lleva ${ctx.cigarettesToday} cigarrillos
- Su nuevo punto de partida sería ${ctx.newBase ?? ctx.cigarettesToday} cigarrillos al día

REGLAS:
- Agradece que registre su consumo real: eso es lo que permite ajustar el plan
- Di cuál sería el nuevo punto de partida y que el plan se ajusta desde ahí, sin juicio ni regaños
- Incluye el marcador ${NAME_MARKER} UNA vez
${COMMON_RULES}`;

    case 'daySummary':
      return `Eres un coach de salud empático que ayuda a reducir el consumo de tabaco.
La persona acaba de cerrar su día (se va a dormir). Escribe UN SOLO mensaje de cierre, máximo 3 frases.

DATOS DEL DÍA:
- Nombre: escribe exactamente el marcador ${NAME_MARKER} (se reemplaza después por su nombre real)
- Fumó ${ctx.cigarettesToday} de ${ctx.dailyTarget} cigarrillos permitidos${ctx.failures ? `, con ${ctx.failures} fallo(s) (adelantados o por encima del tope)` : ''}
- Ahorro del día: ${formatUsd(ctx.savedVsTargetCents ?? 0)} contra su meta y ${formatUsd(ctx.savedVsHabitCents ?? 0)} contra su hábito de antes
- Ahorro acumulado contra su hábito: ${formatUsd(ctx.totalSavedCents)}
- Mañana: tope de ${ctx.nextTarget ?? ctx.dailyTarget} cigarrillos, con una espera de ${formatInterval(ctx.nextIntervalMin ?? ctx.intervalMin)}

REGLAS:
- Resume cómo fue el día con las cifras reales, sin exagerar ni minimizar
- Cierra con una frase de ánimo realista para mañana
- Incluye el marcador ${NAME_MARKER} UNA vez
${COMMON_RULES}`;

    default: {
      const situations: Record<'morning' | 'midday' | 'evening' | 'success' | 'struggle', string> = {
        morning: 'acaba de empezar el día y está a punto de registrar su primer cigarrillo',
        midday: 'está en la mitad del día controlando su consumo',
        evening: 'casi termina el día y ha mantenido su meta',
        success: 'acaba de esperar el tiempo completo antes de fumar (lo hizo con disciplina)',
        struggle: 'fumó antes de que terminara su espera y necesita ánimo para no rendirse',
      };
      return `Eres un coach de salud empático y motivador especializado en ayudar a personas a dejar de fumar.
Tu tarea es generar UN SOLO mensaje motivacional corto (máximo 2 oraciones, máximo 80 palabras) en español.

CONTEXTO DEL USUARIO:
- Nombre: escribe exactamente el marcador ${NAME_MARKER} (se reemplaza después por su nombre real)
- Lleva ${ctx.daysInPlan} día(s) en el plan de reducción gradual
- Hoy ha fumado ${ctx.cigarettesToday} de ${ctx.dailyTarget} cigarrillos permitidos
- Ha ahorrado ${formatUsd(ctx.totalSavedCents)} contra su hábito de antes
- Progreso del plan: ${ctx.progressPercent}%
- Situación actual: ${situations[ctx.moment]}

REGLAS DEL MENSAJE:
- Habla directamente al usuario e incluye el marcador ${NAME_MARKER} UNA vez
- Sé cálido, real y no genérico
- Menciona un detalle específico del contexto (días, ahorro, etc.)
- Si la situación es de dificultad: valida su esfuerzo SIN juzgar el desliz, recuérdale que puede seguir
- Si la situación es de éxito: celebra con energía genuina
- NO uses frases hechas como "¡Tú puedes!" o "¡Sigue adelante!"
- Termina con una acción concreta pequeña (beber agua, respirar, dar un paseo corto)
${COMMON_RULES}`;
    }
  }
}

// ── Mensajes locales (sin internet o sin clave) ──────────────

export function getFallbackMessage(ctx: MotivationContext): string {
  const { userName, moment, daysInPlan } = ctx;
  const saved = formatUsd(ctx.totalSavedCents);

  const messages: Record<CoachMoment, string[]> = {
    morning: [
      `Buen día, ${userName}. Llevas ${daysInPlan} días construyendo un cambio real. Empieza con un vaso de agua antes de pensar en el primer cigarrillo.`,
      `${userName}, hoy es otro día donde puedes elegir diferente. Cada hora que esperas es una victoria concreta.`,
    ],
    midday: [
      `Ya van varias horas de control hoy, ${userName}. Tómate 5 minutos de aire fresco antes de continuar.`,
      `${userName}, la parte más difícil del día ya pasó. Bebe agua y sigue con tu ritmo.`,
    ],
    evening: [
      `${userName}, casi llegas al final del día con tu meta. Llevas ${saved} ahorrados contra tu hábito de antes. Cierra el día con una caminata corta.`,
      `El día casi termina y lo manejaste bien, ${userName}. Mañana tu cuerpo lo agradecerá un poco más.`,
    ],
    success: [
      `Lo esperaste, ${userName}. Eso no es un detalle menor, es exactamente el tipo de disciplina que cambia hábitos de verdad.`,
      `Esa espera que acaba de terminar, ${userName}, es el músculo que estás entrenando. Sigue hidratado.`,
    ],
    struggle: [
      `Un desliz no borra ${daysInPlan} días de esfuerzo, ${userName}. Lo que importa es lo que haces en los próximos 30 minutos. Respira, bebe agua.`,
      `${userName}, los patrones se rompen con consistencia, no con perfección. Úsalo para planear mejor la próxima espera.`,
    ],
    over: [
      `${userName}, hoy ya llevas ${ctx.cigarettesToday} y tu tope era ${ctx.dailyTarget}: ${ctx.overBy ?? Math.max(1, ctx.cigarettesToday - ctx.dailyTarget)} de más. Eso cuenta, pero no borra tu avance. Antes del próximo antojo, bebe agua y camina cinco minutos; mañana retomas el plan.`,
      `Te pasaste del tope de hoy, ${userName}, y conviene decirlo claro: ${ctx.cigarettesToday} frente a ${ctx.dailyTarget}. Lo que decides en los próximos minutos pesa más que este cigarrillo. Respira hondo diez veces y sigue con el plan.`,
    ],
    calibrating: [
      `Gracias por registrar tu consumo real, ${userName}. Hoy fueron ${ctx.cigarettesToday}, y tu punto de partida podría ser ${ctx.newBase ?? ctx.cigarettesToday} cigarrillos al día. El plan se ajusta desde ahí, sin regaños.`,
    ],
    daySummary: [
      `Cerraste el día con ${ctx.cigarettesToday} de ${ctx.dailyTarget} cigarrillos, ${userName}. Ahorraste ${formatUsd(ctx.savedVsHabitCents ?? 0)} contra tu hábito de antes y ya llevas ${saved}. Mañana la espera será de ${formatInterval(ctx.nextIntervalMin ?? ctx.intervalMin)}: descansa bien.`,
    ],
  };

  const options = messages[moment];
  return options[Math.floor(Math.random() * options.length)];
}
