// Tests what a test's essays keep in this browser: by section, only while the round goes on, and nothing when storage is
// blocked.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Round } from '@qv/quiz';
import { forgetDrafts, keepDrafts, readDrafts } from '../drafts';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const round = (over: Partial<Round> = {}) =>
  ({
    id: 'r1',
    finished: false,
    drafts: { e1: { text: 'Mi respuesta', revealed: true, criteria: ['a'] } },
    ...over,
  }) as Round;

describe('the drafts of a section', () => {
  it('are kept with their round, by section, and read back as they are', () => {
    keepDrafts('q', 's1', round());
    expect(readDrafts('q', 's1')).toEqual({ roundId: 'r1', drafts: round().drafts });
    expect(readDrafts('q', 's2')).toBeNull();
  });

  it('go when the round ends, is discarded or has none', () => {
    for (const r of [round({ finished: true }), null, { id: 'r2', finished: false } as Round]) {
      keepDrafts('q', 's1', round());
      keepDrafts('q', 's1', r);
      expect(localStorage.getItem('qv-quiz-drafts:q/s1')).toBeNull();
    }
  });

  it('with storage blocked or broken: nothing kept and nothing read', () => {
    localStorage.setItem('qv-quiz-drafts:q/s1', '{roto');
    expect(readDrafts('q', 's1')).toBeNull();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'QuotaExceededError');
    });
    expect(() => keepDrafts('q', 's2', round())).not.toThrow();
    expect(readDrafts('q', 's2')).toBeNull();
  });

  it('every test’s are forgotten at once, and nothing else of the browser', () => {
    keepDrafts('q', 's1', round());
    keepDrafts('otro', 's2', round());
    localStorage.setItem('qv-theme', 'dark');
    forgetDrafts();
    expect(readDrafts('q', 's1')).toBeNull();
    expect(readDrafts('otro', 's2')).toBeNull();
    expect(localStorage.getItem('qv-theme')).toBe('dark');
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    keepDrafts('q', 's1', round());
    expect(() => forgetDrafts()).not.toThrow();
  });
});
