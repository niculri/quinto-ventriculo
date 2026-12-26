// What a test may use, so that it gives the same in every run; packages/test-setup does the rest while it runs.

export const tests = {
  files: ['**/*.test.{ts,tsx}', 'apps/*/src/test/**/*.{ts,tsx}', 'db/tests/**/*.ts'],
  // The checks of the author's real content do time their searches: they stop no change.
  ignores: ['**/*.content.ts'],
  rules: { 'qv/no-test-wait': 'error', 'qv/unit-in-memory': 'error' },
};
