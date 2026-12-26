// Vitest project of the importer.
import { defineProject } from 'vitest/config';
import { sameEveryRun, testGroup } from '../../vitestGroups.ts';

export default defineProject({
  test: { ...sameEveryRun, ...testGroup, name: 'importer', testTimeout: 30_000 },
});
