// Publishing and undoing to the end, as the panel does: the start, every batch of the atlas and the finish.
type Row = Record<string, unknown>;
type Run = <T = Row>(sql: string, params?: unknown[]) => Promise<T[]>;

export async function releaseCall(run: Run, fn: string, p: unknown): Promise<Row> {
  return (await run<{ r: Row }>(`select public.${fn}($1::jsonb) as r`, [p]))[0]!.r;
}

async function batches(run: Run, fn: string, id: unknown, by: unknown, task: Row) {
  let now = task;
  while (now.stage === 'review' || now.stage === 'batches')
    now = await releaseCall(run, fn, { id, by });
  return now;
}

/** What publish_release_finish() gives back (publish_release(), before publishing in batches). */
export async function publishToTheEnd(run: Run, p: Row): Promise<Row> {
  const started = await releaseCall(run, 'publish_release', p);
  // (a database migrated only up to an older publish_release, which published in one call)
  if (!('task' in started)) return started;
  await batches(run, 'publish_release_step', started.id, p.by, started.task as Row);
  return releaseCall(run, 'publish_release_finish', {
    id: started.id,
    by: p.by,
  });
}

/** What revert_release() gives back without atlas rows, or revert_release_finish() with them. */
export async function revertToTheEnd(run: Run, id: number, by: string): Promise<Row> {
  const started = await releaseCall(run, 'revert_release', { id, by });
  if (!('task' in started)) return started;
  await batches(run, 'revert_release_step', id, by, started.task as Row);
  return releaseCall(run, 'revert_release_finish', { id, by });
}

/** Discards the task half done, if there is one, to the end. */
export async function discardTask(run: Run, by = 'dueno@ug.uchile.cl'): Promise<Row | null> {
  const task = (await run<{ r: Row | null }>('select public.release_task() as r'))[0]!.r;
  if (task === null) return null;
  const fn = task.kind === 'publish' ? 'publish_release_discard' : 'revert_release_discard';
  let now: Row;
  do now = await releaseCall(run, fn, { id: task.releaseId, by });
  while (now.stage !== 'discarded');
  return now;
}
