// Vitest project of the gymkana package.
import { defineProject } from 'vitest/config';
import { sameEveryRun } from '../../vitestGroups.ts';

export default defineProject({ test: { ...sameEveryRun, name: 'gymkana' } });
