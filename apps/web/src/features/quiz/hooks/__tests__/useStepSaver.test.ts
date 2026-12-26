// Tests of the page's step saver: what waits sent as the page hides or is left, and «leave?» only when it could lose
// something.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuizRepository, QuizStep } from '../../api/repository';
import { useStepSaver } from '../useStepSaver';

let visibility: DocumentVisibilityState = 'visible';

function repository(fail = false) {
  const sent: { step: QuizStep; keepalive: boolean }[] = [];
  const repo: QuizRepository = {
    load: async () => ({}),
    owner: () => 'u1',
    openRounds: async () => [],
    history: async () => ({ rounds: [], answers: [] }),
    questionStatus: async () => [],
    save: async (step, options = {}) => {
      if (fail) throw new Error('sin conexión');
      sent.push({ step, keepalive: options.keepalive ?? false });
    },
  };
  return { repo, sent };
}

const step: QuizStep = {
  quizId: 'q',
  sectionId: 's',
  round: 'a',
  answer: {
    roundId: 'r1',
    questionId: 'p0',
    position: 0,
    chosen: 0,
    correct: true,
    answeredAt: '2026-12-18T10:00:00.000Z',
  },
};

const leaving = () => {
  const e = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
};

beforeEach(() => {
  localStorage.clear();
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('useStepSaver', () => {
  it('sends what waits with `keepalive` as the page hides, and as any other once it shows again', async () => {
    const { repo, sent } = repository();
    const { result } = renderHook(() => useStepSaver(repo));
    act(() => result.current.saver.push(step));
    expect(sent).toEqual([]);
    visibility = 'hidden';
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await result.current.saver.flush();
    });
    expect(sent.map((s) => s.keepalive)).toEqual([true]);
    visibility = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    await act(async () => {
      result.current.saver.push(step);
      await result.current.saver.flush();
    });
    expect(sent.map((s) => s.keepalive)).toEqual([true, false]);
  });

  it('sends it as the page goes, even if it never said it was hidden', async () => {
    const { repo, sent } = repository();
    const { result } = renderHook(() => useStepSaver(repo));
    await act(async () => {
      result.current.saver.push(step);
      window.dispatchEvent(new Event('pagehide'));
      await result.current.saver.flush();
    });
    expect(sent.map((s) => s.keepalive)).toEqual([true]);
  });

  it('a page restored from the cache is shown again only if it is visible', async () => {
    const { repo, sent } = repository();
    const { result } = renderHook(() => useStepSaver(repo));
    visibility = 'hidden';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pageshow'));
    });
    await act(async () => {
      result.current.saver.push(step);
      await result.current.saver.flush();
    });
    expect(sent.map((s) => s.keepalive)).toEqual([true]);
    visibility = 'visible';
    act(() => {
      window.dispatchEvent(new Event('pageshow'));
    });
    await act(async () => {
      result.current.saver.push(step);
      await result.current.saver.flush();
    });
    expect(sent.map((s) => s.keepalive)).toEqual([true, false]);
  });

  it('sends what waits when the page is left inside the site', async () => {
    const { repo, sent } = repository();
    const { result, unmount } = renderHook(() => useStepSaver(repo));
    act(() => result.current.saver.push(step));
    const saver = result.current.saver;
    unmount();
    await saver.flush();
    expect(sent).toHaveLength(1);
  });

  it('asks before leaving only once a save failed, not for a batch that waits', async () => {
    const { repo } = repository(true);
    const { result, unmount } = renderHook(() => useStepSaver(repo));
    act(() => result.current.saver.push(step));
    expect(leaving()).toBe(false);
    expect(result.current.status).toBe('saving');
    vi.useFakeTimers();
    await act(async () => {
      const done = result.current.saver.flush();
      await vi.advanceTimersByTimeAsync(5000);
      await done;
    });
    expect(result.current.status).toBe('failed');
    expect(leaving()).toBe(true);
    // Leaving the page tries once more: its retries run out on this clock.
    unmount();
    await vi.advanceTimersByTimeAsync(5000);
  });
});
