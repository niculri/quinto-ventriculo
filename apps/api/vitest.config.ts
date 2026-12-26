// Vitest project of the API.
import { defineProject } from 'vitest/config';
import { sameEveryRun } from '../../vitestGroups.ts';

export default defineProject({
  test: {
    ...sameEveryRun,
    name: 'api',
  },
});
