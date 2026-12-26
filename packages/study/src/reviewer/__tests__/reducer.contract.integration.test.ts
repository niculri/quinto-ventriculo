// Compares the study reducer with the session it replaced, on random sequences of steps, with and without failures.
import { describe, expect, it } from 'vitest';
import { CardChangedError } from './referenceSave';
import { emptyStats, runDifferential } from './harness';
import type { Stats } from './harness';
import { SCENARIOS } from './scenarios';
import type { Scenario } from './fixtures';
import type { Failures } from './FakeRepository';

// The random sequences of each case: the nightly repetition compares all of them, a push a few.
const ALL_SEEDS = !!process.env.QV_REPEAT;
const SEEDS = ALL_SEEDS ? 36 : 3;
const FAILING_SEEDS = ALL_SEEDS ? 8 : 2;
/** How many times something has to have happened; with a few sequences, once. */
const least = (times: number) => (ALL_SEEDS ? times : 0);
const STEPS = 100;
const LONG = 120_000;
const ALL = 600_000;

/** The work of each key, done once whichever test asks for it first: no test counts on another one having run. */
function once<K>(work: (key: K) => Promise<void>) {
  const done = new Map<K, Promise<void>>();
  return (key: K) => {
    const run = done.get(key) ?? work(key);
    done.set(key, run);
    return run;
  };
}

describe('the reducer and the old session, step by step', () => {
  const stats: Stats = emptyStats();
  const compare = once(async (scenario: Scenario) => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      await runDifferential({ scenario, seed, steps: STEPS, stats });
    }
  });
  for (const scenario of SCENARIOS) {
    it(
      `${scenario.name}: ${SEEDS} random sequences give the same figures, rows, queue, saves and calls`,
      () => compare(scenario),
      LONG,
    );
  }

  it(
    'the sequences went through every kind of step they are meant to compare',
    async () => {
      for (const scenario of SCENARIOS) await compare(scenario);
      const n = (m: Map<string, number>, k: string) => m.get(k) ?? 0;
      expect(stats.steps).toBe(SCENARIOS.length * SEEDS * STEPS);
      expect(stats.answers).toBeGreaterThan(least(3000));
      expect(stats.hides).toBeGreaterThan(least(1000));
      expect(stats.flags).toBeGreaterThan(least(500));
      expect(stats.undos).toBeGreaterThan(least(1500));
      expect(stats.undoneAnswers).toBeGreaterThan(least(300));
      expect(stats.skipped).toBeGreaterThan(least(20));
      expect(stats.dayChanges).toBeGreaterThan(least(100));
      expect(stats.buried).toBeGreaterThan(least(100));
      expect(stats.leechesInSimple).toBeGreaterThan(0);
      expect(stats.buriedNoteWithSuspendedSibling).toBeGreaterThan(least(20));
      expect(stats.undoStreaks).toBeGreaterThan(least(100));
      expect(stats.undoneAfterDayChange).toBeGreaterThan(least(30));
      expect(stats.dayRebuiltAside).toBeGreaterThan(least(30));
      for (const toast of [
        'leech',
        'leechSuspended',
        'hidden',
        'skipped',
        'neverAgain',
        'undone',
        'nothingToUndo',
      ]) {
        expect(n(stats.toasts, toast), toast).toBeGreaterThan(least(5));
      }
      for (const call of ['recordReview', 'bury', 'suspend', 'setFlag', 'undo', 'cards']) {
        expect(n(stats.calls, call), call).toBeGreaterThan(least(100));
      }
      expect(stats.prefetches).toBeGreaterThan(least(5000));
    },
    ALL,
  );
});

const NETWORK = () => new Error('No se pudo guardar tu respuesta: TypeError: Failed to fetch');
const OTHER = () => new Error('boom');
const CHANGED = () => new CardChangedError();

describe('the reducer and the old session when saving fails', () => {
  const stats: Stats = emptyStats();
  const ERRORS = [
    ['a message of the repository', NETWORK],
    ['any other error', OTHER],
    ['a card changed elsewhere', CHANGED],
  ] as const;
  const compare = once(async (error: () => Error) => {
    for (const scenario of SCENARIOS) {
      for (let seed = 1; seed <= FAILING_SEEDS; seed++) {
        const failures: Failures = new Map([[1 + (seed % 7), error]]);
        await runDifferential({ scenario, seed, steps: 60, failures, settleOften: 0.5, stats });
      }
    }
  });
  for (const [name, error] of ERRORS) {
    it(
      `${name}: the session stops at the same step, and what was waiting is not written`,
      () => compare(error),
      LONG,
    );
  }

  it(
    'the failures stopped sessions in the middle of the sequences',
    async () => {
      for (const [, error] of ERRORS) await compare(error);
      expect(stats.failures).toBeGreaterThan(least(100));
    },
    ALL,
  );
});
