// Vitest project of the API.
import { defineProject } from 'vitest/config';
import { sameEveryRun } from '../../vitestGroups.ts';

export default defineProject({
  test: {
    ...sameEveryRun,
    name: 'api',
    // Some hooks build a database (PGlite) with all its migrations: the default 10 s falls short on GitHub.
    hookTimeout: 30_000,
  },
});
