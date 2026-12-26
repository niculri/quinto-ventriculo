// Whether a test file ran whole: with `-t` or `.only`, what its tests did together cannot be asked for.
import { beforeEach } from 'vitest';
import type { RunnerTask } from 'vitest';

const all = (tasks: readonly RunnerTask[]): boolean =>
  tasks.every((t) => t.mode !== 'skip' && (t.type !== 'suite' || all(t.tasks)));

/** Called once at the top of a file; what it returns is for its `afterAll`. */
export function watchTests(): () => boolean {
  let tasks: readonly RunnerTask[] = [];
  beforeEach(({ task }) => {
    ({ tasks } = task.file);
  });
  return () => all(tasks);
}
