// Vitest for the database tests (PGlite).
import { defineProject } from 'vitest/config';
import { sameEveryRun, testGroup } from '../vitestGroups.ts';

export default defineProject({
  test: {
    ...sameEveryRun,
    ...testGroup,
    name: 'db',
    // The test files of a worker share their modules, so tests/pglite.ts builds each database once per worker
    // instead of once per file. No helper of these tests keeps other state between files.
    isolate: false,
    setupFiles: [...sameEveryRun.setupFiles, './tests/setup.ts'],
  },
});
