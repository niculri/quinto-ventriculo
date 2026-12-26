// What a test may use, so that it gives the same in every run; packages/test-setup does the rest while it runs.

/** The checks of the author's real content do time their searches: they stop no change. */
const REAL_CONTENT = '**/*.real.test.ts';

export const tests = {
  files: ['**/*.test.{ts,tsx}', 'apps/*/src/test/**/*.{ts,tsx}', 'db/tests/**/*.ts'],
  ignores: [REAL_CONTENT],
  rules: { 'qv/no-test-wait': 'error', 'qv/unit-in-memory': 'error' },
};
