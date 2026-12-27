// Tests the loading of what draws the formulas: once, with its fonts, and again after a failure.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const engine = { drawMath: () => 'dibujo', mathText: () => 'texto' };
const load = vi.fn<(face: string) => Promise<FontFace[]>>(async () => []);

beforeEach(() => {
  vi.resetModules();
  Object.defineProperty(document, 'fonts', { value: { load }, configurable: true });
});

afterEach(() => {
  delete (document as { fonts?: unknown }).fonts;
  load.mockClear();
  vi.doUnmock('@qv/math');
});

describe('loadMathEngine', () => {
  it('loads once, waits for the letters, and stays loaded', async () => {
    vi.doMock('@qv/math', () => engine);
    const { loadMathEngine, loadedMathEngine } = await import('../mathEngine');
    expect(loadedMathEngine()).toBeNull();
    const first = loadMathEngine();
    expect(loadMathEngine()).toBe(first);
    expect((await first).drawMath('x', false)).toBe('dibujo');
    expect(loadedMathEngine()).toBe(await first);
    expect(load.mock.calls.map(([face]) => face)).toContain('italic 400 1em KaTeX_Math');
  });

  it('a load that fails is asked again the next time', async () => {
    vi.doMock('@qv/math', () => {
      throw new Error('sin red');
    });
    const { loadMathEngine, loadedMathEngine } = await import('../mathEngine');
    await expect(loadMathEngine()).rejects.toThrow();
    vi.doMock('@qv/math', () => engine);
    await loadMathEngine();
    expect(loadedMathEngine()).not.toBeNull();
  });
});
