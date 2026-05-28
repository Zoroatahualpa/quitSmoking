// src/lib/gemini.ts
// ============================================================
// INTEGRACIÓN CON GEMINI API
//
// Cómo obtener tu API KEY GRATIS:
// 1. Ir a https://aistudio.google.com/app/apikey
// 2. Crear una nueva API key (plan gratuito: 15 req/min)
// 3. Agregar al .env: VITE_GEMINI_API_KEY=tu_api_key
//
// Usamos gemini-1.5-flash porque:
//   - Es el más rápido del tier gratuito
//   - 15 RPM gratis, 1 millón de tokens al día
//   - Suficiente para mensajes motivacionales
// ============================================================

const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';

/** Contexto que pasamos al modelo sobre el usuario */
export interface MotivationContext {
  userName: string;
  daysInPlan: number;
  cigarettesToday: number;
  dailyTarget: number;
  totalSavings: number;
  progressPercent: number;
  /** El momento del día: 'morning' | 'midday' | 'evening' | 'success' | 'struggle' */
  moment: 'morning' | 'midday' | 'evening' | 'success' | 'struggle';
}

/**
 * Genera un mensaje motivacional personalizado con Gemini.
 * Retorna el texto del mensaje o un fallback si la API falla.
 */
export async function generateMotivationalMessage(
  context: MotivationContext
): Promise<string> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

  if (!apiKey) {
    console.warn('[Gemini] API key no configurada — usando mensaje de fallback');
    return getFallbackMessage(context);
  }

  const prompt = buildPrompt(context);

  try {
    const response = await fetch(`${GEMINI_API_URL}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.85,        // Un poco de creatividad, no demasiada
          maxOutputTokens: 120,     // Mensajes cortos, adecuados para notificaciones
          topP: 0.9,
        },
        safetySettings: [
          { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
          { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
        ],
      }),
    });

    if (!response.ok) {
      const err = await response.json();
      console.error('[Gemini] Error de API:', err);
      return getFallbackMessage(context);
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';

    // Limpiar el texto de posibles asteriscos o markdown del modelo
    return text.trim().replace(/[*_`#]/g, '');
  } catch (error) {
    console.error('[Gemini] Error de red:', error);
    return getFallbackMessage(context);
  }
}

/**
 * Construye el prompt según el contexto del usuario.
 * Un buen prompt = respuesta más útil y personalizada.
 */
function buildPrompt(ctx: MotivationContext): string {
  const momentDescriptions: Record<MotivationContext['moment'], string> = {
    morning: 'acaba de empezar el día y está a punto de registrar su primer cigarrillo',
    midday: 'está en la mitad del día controlando su consumo',
    evening: 'casi termina el día y ha mantenido su meta',
    success: 'acaba de esperar el tiempo completo antes de fumar (lo hizo con disciplina)',
    struggle: 'fumó antes de tiempo y necesita ánimo para no rendirse',
  };

  const progressEmoji =
    ctx.progressPercent > 75 ? '🏆' :
    ctx.progressPercent > 50 ? '💪' :
    ctx.progressPercent > 25 ? '🌱' : '✨';

  return `Eres un coach de salud empático y motivador especializado en ayudar a personas a dejar de fumar. 
Tu tarea es generar UN SOLO mensaje motivacional corto (máximo 2 oraciones, máximo 80 palabras) en español.

CONTEXTO DEL USUARIO:
- Nombre: ${ctx.userName}
- Lleva ${ctx.daysInPlan} día(s) en el plan de reducción gradual
- Hoy ha fumado ${ctx.cigarettesToday} de ${ctx.dailyTarget} cigarrillos permitidos
- Ha ahorrado $${ctx.totalSavings.toFixed(2)} en total
- Progreso del plan: ${ctx.progressPercent}% ${progressEmoji}
- Situación actual: ${momentDescriptions[ctx.moment]}

REGLAS DEL MENSAJE:
- Habla directamente a ${ctx.userName} (usa su nombre UNA vez)
- Sé cálido, real y no genérico
- Menciona un detalle específico del contexto (días, ahorro, etc.)
- Si "struggle": valida su esfuerzo SIN juzgar el desliz, recuérdale que puede seguir
- Si "success": celebra con energía genuina
- NO uses frases hechas como "¡Tú puedes!" o "¡Sigue adelante!"
- NO uses emojis
- NO menciones medicamentos ni tratamientos médicos
- Termina con una acción concreta pequeña (beber agua, respirar, dar un paseo corto)

Responde SOLO con el mensaje, sin comillas, sin explicaciones adicionales.`;
}

/**
 * Mensajes de fallback cuando la API no está disponible.
 * Están personalizados por momento para no parecer genéricos.
 */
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

/**
 * Determina el "momento" según la hora del día y el estado del usuario.
 * Llamar antes de generateMotivationalMessage para elegir el contexto correcto.
 */
export function determineMoment(
  isEarlySmoke: boolean,
  isSuccess: boolean
): MotivationContext['moment'] {
  if (isEarlySmoke) return 'struggle';
  if (isSuccess) return 'success';
  
  const hour = new Date().getHours();
  if (hour < 11) return 'morning';
  if (hour < 17) return 'midday';
  return 'evening';
}
