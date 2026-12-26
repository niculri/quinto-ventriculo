// The only wait a test may use besides waiting for what it looks at (`findBy…`, `waitFor`) or moving a fake clock.

import type { VitestUtils } from 'vitest';

/** The real one, also while a test has its timers faked. */
const { setTimeout: later } = globalThis;

/**
 * Lets everything already queued run: settled promises, what they start, and the timers of 0 ms set before this one,
 * which run in order. It is not a time to wait.
 */
export const nextTurn = () => new Promise<void>((resolve) => later(() => setImmediate(resolve), 0));

/** `vi.waitFor` gives up after 10 s instead of 1: it answers at once when the signal is there, and a busy computer is slow. */
export function waitLonger(vi: VitestUtils): void {
  const { waitFor } = vi;
  vi.waitFor = (callback, options) =>
    waitFor(callback, typeof options === 'number' ? options : { timeout: 10_000, ...options });
}
