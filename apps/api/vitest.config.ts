// Vitest project of the API.
import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'api',
    // Some hooks build a database (PGlite) with all its migrations: the default 10 s falls short on GitHub.
    hookTimeout: 30_000,
  },
});
