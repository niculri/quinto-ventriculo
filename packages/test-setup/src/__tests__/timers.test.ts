// Tests that a timer left waiting is found and cancelled, and one that ran or was stopped is not.
import { promisify } from 'node:util';
import { expect, it, vi } from 'vitest';
import { stopTimers } from '../timers';
import { nextTurn } from '../wait';

it('cancels the timers left waiting, and says where the ones that repeat come from', async () => {
  const run = vi.fn();
  setTimeout(run, 1);
  setInterval(run, 1);
  const left = stopTimers();
  expect(left).toHaveLength(1);
  expect(left[0]).toContain('timers.test.ts');
  await promisify(setTimeout)(5);
  expect(run).not.toHaveBeenCalled();
  expect(stopTimers()).toEqual([]);
});

it('forgets the one that ran and the one that was stopped', async () => {
  const run = vi.fn();
  setTimeout(run, 0, 'a');
  clearTimeout(setTimeout(run, 1000));
  clearInterval(setInterval(run, 1000));
  clearTimeout(undefined);
  await vi.waitFor(() => {
    expect(run).toHaveBeenCalledWith('a');
  });
  await nextTurn();
  expect(run).toHaveBeenCalledTimes(1);
  expect(stopTimers()).toEqual([]);
});
