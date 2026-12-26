// Tests that a turn lets what was already queued run, also with the timers faked.
import { expect, it, vi } from 'vitest';
import { nextTurn } from '../wait';

it('lets the promises and the timers of 0 ms already queued run', async () => {
  const run: string[] = [];
  setTimeout(() => run.push('timer'), 0);
  void Promise.resolve().then(() => run.push('promise'));
  await nextTurn();
  expect(run).toEqual(['promise', 'timer']);
});

it('goes on with the timers faked', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  await nextTurn();
  vi.useRealTimers();
});
