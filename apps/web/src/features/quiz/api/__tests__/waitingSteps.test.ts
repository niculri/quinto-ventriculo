// Tests of the copy kept in this browser of the steps not saved yet: what is kept, what is read back oldest first, and
// what cannot be read is dropped instead of breaking the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuizStep } from '../repository';
import { keepWaiting, readWaiting } from '../waitingSteps';

const step = (round: string): QuizStep => ({ quizId: 'q', sectionId: 's', round });
const kept = (keeper: string, keptAt: number, sectionId = 's') => ({
  quizId: 'q',
  sectionId,
  keeper,
  keptAt,
});
const keyOf = (rest: string) => `qv-quiz-waiting:u1:q/${rest}`;

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('keepWaiting and readWaiting', () => {
  it('what is kept is read back by its student and test, the oldest first', () => {
    keepWaiting('u1', kept('b', 20), [step('b1')]);
    keepWaiting('u1', kept('a', 10, 'other'), [step('a1'), step('a2')]);
    keepWaiting('u2', kept('c', 5), [step('c1')]);
    expect(readWaiting('u1', 'q')).toEqual([
      { sectionId: 'other', keeper: 'a', keptAt: 10, steps: [step('a1'), step('a2')] },
      { sectionId: 's', keeper: 'b', keptAt: 20, steps: [step('b1')] },
    ]);
    expect(readWaiting('u1', 'another test')).toEqual([]);
  });

  it('keeping no steps forgets the copy', () => {
    keepWaiting('u1', kept('a', 10), [step('a1')]);
    keepWaiting('u1', kept('a', 10), []);
    expect(readWaiting('u1', 'q')).toEqual([]);
    expect(localStorage.length).toBe(0);
  });

  it.each([
    ['text that is not JSON', 'not json', 's/a'],
    ['a copy of another shape', JSON.stringify({ keptAt: 'now', steps: [] }), 's/a'],
    ['a key without a section', JSON.stringify({ keptAt: 1, steps: [] }), '/a'],
    ['a key without a saver', JSON.stringify({ keptAt: 1, steps: [] }), 's/'],
    ['a key without either', JSON.stringify({ keptAt: 1, steps: [] }), 'alone'],
  ])('%s is dropped and removed, and the rest is still read', (_name, value, rest) => {
    localStorage.setItem(keyOf(rest), value);
    keepWaiting('u1', kept('good', 1), [step('g1')]);
    expect(readWaiting('u1', 'q').map((k) => k.keeper)).toEqual(['good']);
    expect(localStorage.getItem(keyOf(rest))).toBeNull();
  });

  it('a browser that does not let it keep the copy is not an error: it stays on the page', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cuota');
    });
    expect(() => {
      keepWaiting('u1', kept('a', 10), [step('a1')]);
    }).not.toThrow();
    expect(readWaiting('u1', 'q')).toEqual([]);
  });

  it('a browser that does not let it read the copy has none', () => {
    keepWaiting('u1', kept('a', 10), [step('a1')]);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(readWaiting('u1', 'q')).toEqual([]);
  });
});
