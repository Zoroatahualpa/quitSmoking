import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_GEMINI_MODEL, buildPrompt, determineMoment, generateMotivationalMessage, getFallbackMessage,
} from './gemini';
import type { MotivationContext } from './gemini';

const ctx: MotivationContext = {
  userName: 'Ana', moment: 'success', daysInPlan: 5, progressPercent: 16,
  cigarettesToday: 3, dailyTarget: 10, intervalMin: 96, totalSavedCents: 450,
};

const ok = (parts: unknown[]) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts } }] }), { status: 200 });
const fail = (status: number, message = '') =>
  new Response(JSON.stringify({ error: { message } }), { status });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('VITE_GEMINI_API_KEY', 'clave-de-prueba');
  vi.stubEnv('VITE_GEMINI_MODEL', '');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const sentBody = (call = 0) => JSON.parse(fetchMock.mock.calls[call][1].body);

describe('generateMotivationalMessage', () => {
  it('sin clave usa mensajes locales y no llama a internet', async () => {
    vi.stubEnv('VITE_GEMINI_API_KEY', '');
    const text = await generateMotivationalMessage(ctx);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(text).toContain('Ana');
  });

  it('usa el modelo por defecto, manda la clave en un encabezado y NO envía el nombre', async () => {
    fetchMock.mockResolvedValue(ok([{ text: 'Hola {{nombre}}, vas bien.' }]));
    await generateMotivationalMessage(ctx);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain(`/models/${DEFAULT_GEMINI_MODEL}:generateContent`);
    expect(url).not.toContain('clave-de-prueba');
    expect(init.headers['x-goog-api-key']).toBe('clave-de-prueba');

    const prompt: string = sentBody().contents[0].parts[0].text;
    expect(prompt).toContain('{{nombre}}');
    expect(prompt).not.toContain('Ana');
    expect(sentBody().generationConfig.maxOutputTokens).toBeGreaterThanOrEqual(512);
  });

  it('VITE_GEMINI_MODEL cambia el modelo sin tocar el código', async () => {
    vi.stubEnv('VITE_GEMINI_MODEL', 'otro-modelo-2');
    fetchMock.mockResolvedValue(ok([{ text: 'Listo.' }]));
    await generateMotivationalMessage(ctx);
    expect(fetchMock.mock.calls[0][0]).toContain('/models/otro-modelo-2:generateContent');
  });

  it('pone el nombre real en el mensaje, aunque tenga símbolos raros', async () => {
    fetchMock.mockResolvedValue(ok([{ text: '"{{nombre}}, lo lograste."' }]));
    const text = await generateMotivationalMessage({ ...ctx, userName: "$&'Ana" });
    expect(text).toBe("$&'Ana, lo lograste.");
  });

  it('ignora las partes de "razonamiento" y limpia el formato', async () => {
    fetchMock.mockResolvedValue(
      ok([{ text: 'pensando…', thought: true }, { text: '**Muy bien**, {{nombre}}.' }]),
    );
    expect(await generateMotivationalMessage(ctx)).toBe('Muy bien, Ana.');
  });

  it('si el modelo no acepta el ajuste de razonamiento, reintenta sin él', async () => {
    fetchMock
      .mockResolvedValueOnce(fail(400, 'Thinking level is not supported for this model'))
      .mockResolvedValueOnce(ok([{ text: 'Respuesta final' }]));
    expect(await generateMotivationalMessage(ctx)).toBe('Respuesta final');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sentBody(0).generationConfig.thinkingConfig).toBeDefined();
    expect(sentBody(1).generationConfig.thinkingConfig).toBeUndefined();
  });

  it('modelo inexistente (404): avisa en consola y usa el mensaje local', async () => {
    fetchMock.mockResolvedValue(fail(404, 'models/viejo is not found'));
    const text = await generateMotivationalMessage(ctx);
    expect(text).toContain('Ana');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String((console.warn as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]))
      .toContain('VITE_GEMINI_MODEL');
  });

  it('sin red o con respuesta vacía usa el mensaje local', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await generateMotivationalMessage(ctx)).toContain('Ana');
    fetchMock.mockResolvedValueOnce(ok([{ text: '   ' }]));
    expect(await generateMotivationalMessage(ctx)).toContain('Ana');
  });
});

describe('prompts de la v1.2: solo cifras, nunca el nombre', () => {
  const over: MotivationContext = { ...ctx, moment: 'over', cigarettesToday: 22, dailyTarget: 20, overBy: 2, intervalMin: 48 };
  it('tope superado: firme, con las cifras del día y sin insultar', () => {
    const p = buildPrompt(over);
    expect(p).toContain('22 cigarrillos con un tope de 20 (2 de más)');
    expect(p).toContain('48 min');
    expect(p).toContain('firme');
    expect(p).toContain('máximo 3 frases');
    expect(p).toContain('Nunca insultes');
    expect(p).not.toContain('Ana');
    expect(p).toContain('{{nombre}}');
  });
  it('ajuste de hábito: reconoce la sinceridad y propone la nueva base', () => {
    const p = buildPrompt({ ...ctx, moment: 'calibrating', cigarettesToday: 22, newBase: 22 });
    expect(p).toContain('nuevo punto de partida sería 22');
    expect(p).toContain('sin juicio ni regaños');
    expect(p).not.toContain('Ana');
  });
  it('resumen del día: ahorro real en dólares contra la meta y contra el hábito', () => {
    const p = buildPrompt({
      ...ctx, moment: 'daySummary', cigarettesToday: 15, dailyTarget: 18, failures: 1,
      savedVsTargetCents: 150, savedVsHabitCents: 250, totalSavedCents: 1250, nextTarget: 18, nextIntervalMin: 54,
    });
    expect(p).toContain('Fumó 15 de 18');
    expect(p).toContain('$1.50 contra su meta y $2.50 contra su hábito');
    expect(p).toContain('$12.50');
    expect(p).toContain('54 min');
    expect(p).not.toContain('Ana');
  });
  it('los momentos normales usan el ahorro real en dólares', () => {
    expect(buildPrompt(ctx)).toContain('$4.50');
  });
  it('los mensajes locales de cada momento existen y llevan las cifras reales', () => {
    expect(getFallbackMessage(over)).toMatch(/22.*20/);
    expect(getFallbackMessage({ ...ctx, moment: 'calibrating', cigarettesToday: 22, newBase: 22 })).toContain('22');
    expect(getFallbackMessage({ ...ctx, moment: 'daySummary', savedVsHabitCents: 250 })).toContain('$2.50');
  });
});

describe('determineMoment', () => {
  it('según cómo fue el cigarrillo y la hora', () => {
    expect(determineMoment('early')).toBe('struggle');
    expect(determineMoment('over')).toBe('over');
    expect(determineMoment('over', true)).toBe('calibrating');
    expect(determineMoment('controlled')).toBe('success');
    expect(determineMoment('first', false, new Date(2026, 0, 1, 8))).toBe('morning');
    expect(determineMoment('first', false, new Date(2026, 0, 1, 13))).toBe('midday');
    expect(determineMoment('first', false, new Date(2026, 0, 1, 20))).toBe('evening');
  });
});
