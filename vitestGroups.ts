// What every project of tests shares: what they run under, and the two groups, the code and the real content.
import { fileURLToPath } from 'node:url';

const CONTENT = '**/*.content.ts';

/**
 * The code runs on every push; the author's real content (`*.content.ts`), once a day in the private repository's
 * workflow, with `QV_TESTS=content`.
 */
export const testGroup = process.env.QV_TESTS === 'content' ? { include: [CONTENT] } : {};

/** What every test runs under (packages/test-setup). */
export const sameEveryRun = {
  setupFiles: [fileURLToPath(new URL('./packages/test-setup/src/setup.ts', import.meta.url))],
  env: { TZ: 'America/Santiago' },
  // Only to end a test that hangs: a limit near what the work takes would fail by chance on a busy computer.
  testTimeout: 120_000,
  hookTimeout: 120_000,
};
