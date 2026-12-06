// A publication or an undo of the atlas, a batch at a time: running its batches or discarding it to the end, and the
// line its progress bar shows.
import type { ReleaseTask } from '@qv/schema';
import { releaseTaskStrings as s } from './strings/releaseTask.strings';

type Call = (id: number) => Promise<ReleaseTask>;

const moving = (task: ReleaseTask) => task.stage === 'review' || task.stage === 'batches';

/** Asks for the next batch until only the finish is left; `show` gets every step. */
export async function runBatches(
  task: ReleaseTask,
  step: Call,
  show: (task: ReleaseTask) => void,
): Promise<ReleaseTask> {
  let now = task;
  show(now);
  while (moving(now)) {
    now = await step(now.releaseId);
    show(now);
  }
  return now;
}

/** Puts back what the task wrote, a batch at a time, until nothing of it is left. */
export async function discardAll(
  task: ReleaseTask,
  discard: Call,
  show: (task: ReleaseTask) => void,
): Promise<ReleaseTask> {
  let now = task;
  do {
    now = await discard(now.releaseId);
    show(now);
  } while (now.stage !== 'discarded');
  return now;
}

const count = (n: number) => n.toLocaleString('es-CL');

/**
 * The table being written: forward, the first one not done; going back, the last one with rows left (the batches
 * write parents first and put back children first).
 */
function current(task: ReleaseTask) {
  const back = task.undoing;
  const tables = back ? [...task.tables].reverse() : task.tables;
  return tables.find((t) => (back ? t.done > 0 : t.done < t.total)) ?? tables.at(-1) ?? null;
}

/** «Atlas: 34.000 de 71.364 términos». */
export function progressLine(task: ReleaseTask): string {
  if (task.stage === 'review') return s.review(count(task.done), count(task.total));
  const t = current(task);
  if (!t) return s.noRows;
  return s.line(count(t.done), count(t.total), s.tables[t.table] ?? t.table);
}

/** How far the whole task went, 0 to 100. */
export const progressPercent = (task: ReleaseTask) =>
  task.total === 0 ? 100 : Math.round((task.done / task.total) * 100);
