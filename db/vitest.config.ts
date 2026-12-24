// Vitest for the database tests (PGlite).
import { defineProject } from 'vitest/config';
import { testGroup } from '../vitest.groups.ts';

export default defineProject({
  test: {
    ...testGroup,
    name: 'db',
    testTimeout: 30_000,
    // A hook that builds a database and fills it takes as long as a test: the default 10 s falls short on a busy machine.
    hookTimeout: 30_000,
    // The test files of a worker share their modules, so tests/pglite.ts builds each database once per worker
    // instead of once per file. No helper of these tests keeps other state between files.
    isolate: false,
    setupFiles: ['./tests/setup.ts'],
  },
});
