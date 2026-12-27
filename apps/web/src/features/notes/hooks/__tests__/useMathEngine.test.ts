// Tests when an article may be drawn: at once without formulas; with them, once what draws them is here.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadMathEngine, loadedMathEngine } from '../../api/mathEngine';
import type { MathEngine } from '../../model/math';
import { useMathEngine } from '../useMathEngine';

vi.mock('../../api/mathEngine', () => ({ loadMathEngine: vi.fn(), loadedMathEngine: vi.fn() }));

const engine: MathEngine = { drawMath: () => '', mathText: () => '' };
const FORMULA = '<p><span class="math-inline">x</span></p>';

let resolve: (engine: MathEngine) => void;
let reject: (error: unknown) => void;

beforeEach(() => {
  vi.mocked(loadedMathEngine).mockReturnValue(null);
  vi.mocked(loadMathEngine)
    .mockReset()
    .mockImplementation(
      () =>
        new Promise((yes, no) => {
          resolve = yes;
          reject = no;
        }),
    );
});

describe('useMathEngine', () => {
  it('without formulas, or before the note arrives, nothing loads and nothing waits', () => {
    const { result, rerender } = renderHook(({ html }) => useMathEngine(html), {
      initialProps: { html: undefined as string | undefined },
    });
    expect(result.current).toEqual({ engine: null, ready: true });
    rerender({ html: '<p>Hola</p>' });
    expect(result.current).toEqual({ engine: null, ready: true });
    expect(loadMathEngine).not.toHaveBeenCalled();
  });

  it('with formulas it waits for the engine', async () => {
    const { result } = renderHook(() => useMathEngine(FORMULA));
    expect(result.current).toEqual({ engine: null, ready: false });
    await act(async () => resolve(engine));
    expect(result.current).toEqual({ engine, ready: true });
  });

  it('once loaded, the next article does not wait', () => {
    vi.mocked(loadedMathEngine).mockReturnValue(engine);
    const { result } = renderHook(() => useMathEngine(FORMULA));
    expect(result.current).toEqual({ engine, ready: true });
    expect(loadMathEngine).not.toHaveBeenCalled();
  });

  it('a load that fails is thrown to the page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { rerender } = renderHook(() => useMathEngine(FORMULA));
    await expect(
      act(async () => {
        reject(new Error('sin red'));
        await Promise.resolve();
        rerender();
      }),
    ).rejects.toThrow('sin red');
  });

  it('leaving before it ends changes nothing', async () => {
    const done = renderHook(() => useMathEngine(FORMULA));
    done.unmount();
    await act(async () => resolve(engine));
    const failed = renderHook(() => useMathEngine(FORMULA));
    failed.unmount();
    await act(async () => reject(new Error('sin red')));
    expect(failed.result.current.ready).toBe(false);
  });
});
