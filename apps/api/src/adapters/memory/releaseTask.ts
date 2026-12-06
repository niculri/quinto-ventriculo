// A publication or an undo half done without a database (demo and e2e): the atlas rows it moves, a batch at a time,
// forward or back, as the content database's tasks count them.
import type { ReleaseTask } from '@qv/schema';
import type { ReleasePlates } from '@qv/schema/release';

/** Rows per batch: small, so that the demo shows the progress. */
const BATCH = 20;
/** The demo has no terms of its own: each plate counts as this many. */
const TERMS_PER_PLATE = 20;

type Tables = ReleaseTask['tables'];

/** The atlas rows a draft with these plate changes moves. */
export function atlasRows(plates: ReleasePlates): Tables {
  const n = plates.added + plates.changed + plates.removed;
  if (n === 0) return [];
  return [
    { table: 'plates', total: n, done: 0 },
    { table: 'plate_terms', total: n * TERMS_PER_PLATE, done: 0 },
  ];
}

const sum = (tables: Tables) => tables.reduce((a, t) => a + t.done, 0);

function withTables(task: ReleaseTask, tables: Tables): ReleaseTask {
  const done = sum(tables);
  const stage = task.undoing
    ? done === 0
      ? 'discarded'
      : 'discarding'
    : done >= task.total
      ? 'finish'
      : 'batches';
  return { ...task, tables, done, stage };
}

export function startTask(
  kind: ReleaseTask['kind'],
  release: { id: number; title: string },
  tables: Tables,
  by: string,
): ReleaseTask {
  const fresh: ReleaseTask = {
    releaseId: release.id,
    kind,
    title: release.title,
    undoing: false,
    startedAt: new Date().toISOString(),
    startedBy: by,
    total: tables.reduce((a, t) => a + t.total, 0),
    done: 0,
    tables: [],
    stage: 'batches',
  };
  return withTables(fresh, tables);
}

/** The next batch: parents first, as publishing writes them. */
export function stepTask(task: ReleaseTask): ReleaseTask {
  let left = BATCH;
  const tables = task.tables.map((t) => {
    const more = Math.min(left, t.total - t.done);
    left -= more;
    return { ...t, done: t.done + more };
  });
  return withTables(task, tables);
}

/** A batch back, children first. */
export function discardStep(task: ReleaseTask): ReleaseTask {
  let left = BATCH;
  const tables = [...task.tables]
    .reverse()
    .map((t) => {
      const less = Math.min(left, t.done);
      left -= less;
      return { ...t, done: t.done - less };
    })
    .reverse();
  return withTables({ ...task, undoing: true }, tables);
}
