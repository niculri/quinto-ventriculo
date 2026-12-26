// Vitest project of @qv/anki-format.
import { defineProject } from 'vitest/config';
import { sameEveryRun } from '../../vitestGroups.ts';

export default defineProject({ test: { ...sameEveryRun, name: 'anki-format' } });
