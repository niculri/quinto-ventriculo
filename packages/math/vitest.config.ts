// Vitest project of the math package.
import { defineProject } from 'vitest/config';
import { sameEveryRun } from '../../vitestGroups.ts';

export default defineProject({ test: { ...sameEveryRun, name: 'math' } });
