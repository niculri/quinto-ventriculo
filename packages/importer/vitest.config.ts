// Vitest project of the importer.
import { defineProject } from 'vitest/config';
import { testGroup } from '../../vitestGroups.ts';

export default defineProject({ test: { ...testGroup, name: 'importer', testTimeout: 30_000 } });
