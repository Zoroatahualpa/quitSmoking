import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GEMINI_MODEL, determineMoment, generateMotivationalMessage } from './gemini';
import type { MotivationContext } from './gemini';

const ctx: MotivationContext = {
  userName: 'Ana',
  daysInPlan: 5,
  cigarettesToday: 3,
  dailyTarget: 10,
  totalSavings: 4.5,
  progressPercent: 16,
  moment: 'success',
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
    // el tope de salida incluye el "razonamiento" del modelo: debe ser holgado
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

describe('determineMoment', () => {
  it('según cómo fue el cigarrillo y la hora', () => {
    expect(determineMoment('early')).toBe('struggle');
    expect(determineMoment('over')).toBe('struggle');
    expect(determineMoment('controlled')).toBe('success');
    expect(determineMoment('first', new Date(2026, 0, 1, 8))).toBe('morning');
    expect(determineMoment('first', new Date(2026, 0, 1, 13))).toBe('midday');
    expect(determineMoment('first', new Date(2026, 0, 1, 20))).toBe('evening');
  });
});
