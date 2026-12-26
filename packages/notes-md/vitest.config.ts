// Vitest project of the notes-md package.
import { defineProject } from 'vitest/config';
import { sameEveryRun } from '../../vitestGroups.ts';

export default defineProject({ test: { ...sameEveryRun, name: 'notes-md' } });
