// The only wait a test may use besides waiting for what it looks at (`findBy…`, `waitFor`) or moving a fake clock.

/** The real one, also while a test has its timers faked. */
const { setTimeout: later } = globalThis;

/**
 * Lets everything already queued run: settled promises, what they start, and the timers of 0 ms set before this one,
 * which run in order. It is not a time to wait.
 */
export const nextTurn = () => new Promise<void>((resolve) => later(() => setImmediate(resolve), 0));
