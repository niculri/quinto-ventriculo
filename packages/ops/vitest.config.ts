// Vitest project for the ops scripts.
import { defineProject } from 'vitest/config';
import { sameEveryRun } from '../../vitestGroups.ts';

export default defineProject({ test: { ...sameEveryRun, name: 'ops' } });
