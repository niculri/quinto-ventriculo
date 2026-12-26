// Publishing and undoing the atlas in batches: what students see meanwhile, the finish, a cut that goes on or is
// discarded, what refuses while a task is half done, and the migration over a database with a publication.
import type { PGlite } from '@electric-sql/pglite';
import { CloudTarget } from '@qv/importer';
import type { ImportedPlate } from '@qv/importer';
import { beforeEach, describe, expect, it } from 'vitest';
import { BC, article, bundleOf, everything, serviceRpc } from '../helpers/importFixtures';
import { labeled, mediaOf, memoryStore, platesBundle, platesTarget } from '../helpers/plates';
import { queriesOn } from '../helpers/queries';
import { discardTask, publishToTheEnd, releaseCall, revertToTheEnd } from '../helpers/releases';
import { applyMigration, closeAfterEachTest, createDatabase } from '../pglite';

closeAfterEachTest();

type Row = Record<string, unknown>;
type Task = { releaseId: number; stage: string; total: number; done: number; tables: Row[] };

const MIGRATION = '20261210000000_publish_batches.sql';
const BY = 'dueno@ug.uchile.cl';
const ONE = labeled('atlas:p-1', 'Lámina uno', ['Nervio frénico', 'Diente canino']);
const TWO = labeled('atlas:p-2', 'Lámina dos', ['Dientes', 'Arteria carótida común']);
const TWO_AGAIN = labeled('atlas:p-2', 'Lámina dos', ['Dientes', 'Arteria carótida interna']);
const THREE = labeled('embrio:p-3', 'Embrión', ['Mesonefros', 'Metanefros']);
const FOUR = labeled('atlas:p-4', 'Lámina cuatro', [
  'Nervio vago',
  'Nervio frénico',
  'Vena yugular',
]);

let db: PGlite;
const { q, service } = queriesOn(() => db);

async function saveDraft(plates: ImportedPlate[]) {
  const bundle = platesBundle(plates);
  await platesTarget(() => db, 'draft', memoryStore().store).save(bundle, mediaOf(bundle));
}

/** An article of the draft that changes: something to publish that is not the atlas. */
async function changeAnArticle(text: string) {
  const parts = everything();
  parts.notes[0] = article('AP-BC-C2-08', BC, text, 1);
  const { bundle, media } = bundleOf(parts);
  await new CloudTarget({ db: serviceRpc(() => db, [], 'draft'), store: memoryStore().store }).save(
    bundle,
    media,
  );
}

async function request() {
  const fp = (await service<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
  for (const mark of ['phone', 'answers']) {
    await service('select public.set_release_mark($1, $2, true, $3)', [fp, mark, 'dueño']);
  }
  return {
    fingerprint: fp,
    title: 'Cambios del sitio',
    schemaVersion: 1,
    checks: { blocking: 0, ready: true, warnings: [] },
    by: BY,
  };
}

const start = async () =>
  (await releaseCall(service, 'publish_release', await request())) as { id: number; task: Task };
const call = async (fn: string, id: number) =>
  (await releaseCall(service, fn, { id, by: BY })) as Task;
const batchSize = (n: number) =>
  q(`create or replace function public.release_batch_size() returns integer language sql immutable
     set search_path = '' as $$ select ${String(n)} $$`);

const one = async <T = unknown>(sql: string) => (await service<{ r: T }>(sql))[0]!.r;
const found = async (query: string) =>
  (await one<{ plates: { id: string }[] }>(`select public.search_plates('${query}') as r`)).plates
    .map((p) => p.id)
    .sort();
const atlasHidden = async () => ({
  books: await one('select public.plate_books() as r'),
  detail: await one(`select public.plate_detail('atlas:p-2') as r`),
  found: await found('nervio'),
  status: await one('select public.plates_status() as r'),
});
const HIDDEN = { books: [], detail: null, found: [], status: { updating: true } };

const digests = async (schema = 'public') =>
  (await q<{ r: Record<string, unknown> }>(`select public.release_digests('${schema}') as r`))[0]!
    .r;
const batched = async () =>
  (await q<{ tbl: string }>('select tbl from public.release_tables() where batched')).map(
    (r) => r.tbl,
  );
const withoutAtlas = async (d: Record<string, unknown>) => {
  const atlas = await batched();
  return Object.fromEntries(Object.entries(d).filter(([t]) => !atlas.includes(t)));
};
const release = async (id: number) =>
  (
    await q<{ status: string; before_digests: unknown; public_digests: unknown }>(
      'select status, before_digests, public_digests from public.releases where id = $1',
      [id],
    )
  )[0];
const log = async () =>
  (
    await one<{ releases: { id: number; status: string; canRevert: boolean }[] }>(
      'select public.release_log() as r',
    )
  ).releases.map(({ id, status, canRevert }) => ({ id, status, canRevert }));

/** Every step, checking after each that the atlas is hidden and nothing else of public moved. */
async function stepsHidden(fn: string, id: number, first: Task) {
  const rest = await withoutAtlas(await digests());
  let task = first;
  let steps = 0;
  while (task.stage === 'review' || task.stage === 'batches') {
    task = await call(fn, id);
    steps += 1;
    expect(await atlasHidden()).toEqual(HIDDEN);
    expect(await withoutAtlas(await digests())).toEqual(rest);
  }
  return { task, steps };
}

beforeEach(async () => {
  db = await createDatabase('content');
  const { bundle, media } = bundleOf(everything());
  await new CloudTarget({ db: serviceRpc(() => db, []), store: memoryStore().store }).save(
    bundle,
    media,
  );
  await service('select public.reset_draft()');
  await saveDraft([ONE, TWO]);
  await publishToTheEnd(service, await request());
  await batchSize(2);
});

describe('publishing the atlas in batches', () => {
  it('meanwhile the atlas answers as with none and nothing else changes; the finish writes the rest and shows it all', async () => {
    await saveDraft([TWO_AGAIN, THREE, FOUR]);
    await changeAnArticle('Transcripción, segunda parte');
    const before = await digests();
    expect(await found('nervio')).toEqual(['atlas:p-1']);

    const started = await start();
    expect(started.task).toMatchObject({ releaseId: 2, stage: 'review', done: 0 });
    expect(started.task.total).toBeGreaterThan(4);
    expect(await atlasHidden()).toEqual(HIDDEN);
    expect(await log()).toEqual([{ id: 1, status: 'published', canRevert: false }]);

    const { task, steps } = await stepsHidden('publish_release_step', 2, started.task);
    expect(steps).toBeGreaterThan(2);
    expect(task.stage).toBe('finish');
    expect(task.done).toBe(task.total);
    expect(task.tables.every((t) => t.done === t.total)).toBe(true);
    expect(await withoutAtlas(await digests())).toEqual(await withoutAtlas(before));

    const done = (await call('publish_release_finish', 2)) as unknown as { changes: Row };
    expect(Object.keys(done.changes)).toEqual(expect.arrayContaining(['notes', 'plate_terms']));
    expect(await found('nervio')).toEqual(['atlas:p-4']);
    expect(await found('mesonefros')).toEqual(['embrio:p-3']);
    expect(await atlasHidden()).toMatchObject({ status: { updating: false } });
    expect(await one('select public.release_task() as r')).toBeNull();
    expect(await log()).toEqual([
      { id: 2, status: 'published', canRevert: true },
      { id: 1, status: 'published', canRevert: false },
    ]);
    // The same digests as publishing at once: the ones before, and the ones after read whole.
    const now = await digests();
    expect(await release(2)).toEqual({
      status: 'published',
      before_digests: before,
      public_digests: now,
    });
    expect(now).toEqual(await digests('draft'));
    expect(await q('select * from public.draft_drift()')).toEqual([]);
  });

  it('undoing goes in batches too, with the atlas hidden, and leaves public as it was before', async () => {
    await saveDraft([TWO_AGAIN, THREE, FOUR]);
    await changeAnArticle('Transcripción, segunda parte');
    const before = await digests();
    await publishToTheEnd(service, await request());

    const started = (await releaseCall(service, 'revert_release', { id: 2, by: BY })) as {
      id: number;
      task: Task;
    };
    expect(started.task).toMatchObject({ kind: 'revert', stage: 'batches', done: 0 });
    expect(await atlasHidden()).toEqual(HIDDEN);
    expect(await log()).toEqual([
      { id: 2, status: 'published', canRevert: false },
      { id: 1, status: 'published', canRevert: false },
    ]);
    await expect(call('revert_release_finish', 2)).rejects.toThrow(
      /revert_release_finish: pending/,
    );
    const { steps } = await stepsHidden('revert_release_step', 2, started.task);
    expect(steps).toBeGreaterThan(2);
    const done = await releaseCall(service, 'revert_release_finish', { id: 2, by: BY });
    expect(done).toMatchObject({ id: 2, revertedAt: expect.any(String) as unknown });
    expect(await digests()).toEqual(before);
    expect(await found('nervio')).toEqual(['atlas:p-1']);
    expect((await release(2))!.status).toBe('reverted');
  });

  it('the finish refuses while rows of the atlas are left, and a step after the last one changes nothing', async () => {
    await saveDraft([ONE, TWO, THREE]);
    const { task } = await start();
    await expect(call('publish_release_finish', 2)).rejects.toThrow(
      /publish_release_finish: pending/,
    );
    let now = task;
    while (now.stage === 'review' || now.stage === 'batches')
      now = await call('publish_release_step', 2);
    const after = await digests();
    expect(await call('publish_release_step', 2)).toEqual(now);
    expect(await digests()).toEqual(after);
    await call('publish_release_finish', 2);
    expect(await found('mesonefros')).toEqual(['embrio:p-3']);
  });

  it('a publication without atlas rows has no batches: the finish publishes, and undoing takes one call', async () => {
    await changeAnArticle('Transcripción, segunda parte');
    const { task } = await start();
    expect(task).toMatchObject({ total: 0, done: 0, stage: 'finish', tables: [] });
    expect(await found('nervio')).toEqual(['atlas:p-1']);
    await call('publish_release_finish', 2);
    expect((await release(2))!.status).toBe('published');
    expect(await releaseCall(service, 'revert_release', { id: 2, by: BY })).toMatchObject({
      id: 2,
      revertedAt: expect.any(String) as unknown,
    });
    expect(await one('select public.release_task() as r')).toBeNull();
  });
});

describe('a task cut halfway', () => {
  it('goes on from where it stopped, and meanwhile nothing else writes', async () => {
    await saveDraft([TWO_AGAIN, THREE, FOUR]);
    const marks = await request();
    const { task } = (await releaseCall(service, 'publish_release', marks)) as { task: Task };
    let cut = task;
    while (cut.stage === 'review' || cut.done === 0) cut = await call('publish_release_step', 2);
    expect(cut.stage).toBe('batches');
    expect(await one('select public.release_task() as r')).toEqual(cut);

    await expect(releaseCall(service, 'publish_release', marks)).rejects.toThrow(
      /publish_release: busy/,
    );
    await expect(releaseCall(service, 'revert_release', { id: 1, by: BY })).rejects.toThrow(
      /revert_release: busy/,
    );
    await expect(service('select public.reset_draft()')).rejects.toThrow(/reset_draft: busy/);
    await expect(q('select public.rebuild_draft()')).rejects.toThrow(/rebuild_draft: busy/);
    // (a mark that changes nothing is let through: it refuses as always, for an old fingerprint)
    await expect(
      service('select public.set_release_mark($1, $2, true, $3)', [
        marks.fingerprint,
        'phone',
        'x',
      ]),
    ).rejects.toThrow(/set_release_mark: the draft changed/);
    await expect(
      service('select public.set_release_mark($1, $2, false, $3)', [
        marks.fingerprint,
        'phone',
        'x',
      ]),
    ).rejects.toThrow(/set_release_mark: busy/);
    await expect(saveDraft([ONE])).rejects.toThrow(/busy/);
    await expect(changeAnArticle('Otra cosa')).rejects.toThrow(/busy/);

    let now = cut;
    while (now.stage === 'review' || now.stage === 'batches')
      now = await call('publish_release_step', 2);
    await call('publish_release_finish', 2);
    expect(await found('nervio')).toEqual(['atlas:p-4']);
    expect(await digests()).toEqual(await digests('draft'));
  });

  it('discarded, leaves public as it was, and the publication before can still be undone', async () => {
    const atStart = await digests();
    await saveDraft([TWO_AGAIN, THREE, FOUR]);
    await changeAnArticle('Transcripción, segunda parte');
    let task = (await start()).task;
    while (task.stage === 'review' || task.done === 0) task = await call('publish_release_step', 2);

    const discarding = await call('publish_release_discard', 2);
    expect(discarding).toMatchObject({ stage: 'discarding' });
    expect(await atlasHidden()).toEqual(HIDDEN);
    await expect(call('publish_release_step', 2)).rejects.toThrow(
      /publish_release_step: discarding/,
    );
    await expect(call('publish_release_finish', 2)).rejects.toThrow(
      /publish_release_finish: discarding/,
    );
    expect(await discardTask(service)).toMatchObject({ releaseId: 2, stage: 'discarded' });

    expect(await digests()).toEqual(atStart);
    expect(await q('select id from public.releases')).toEqual([{ id: 1 }]);
    expect(await found('nervio')).toEqual(['atlas:p-1']);
    expect(await log()).toEqual([{ id: 1, status: 'published', canRevert: true }]);
    await revertToTheEnd(service, 1, BY);
    expect(await found('nervio')).toEqual([]);
  });

  it('an undo discarded halfway leaves the publication as it was, and it can be undone later', async () => {
    const published = (await release(1))!.public_digests;
    const { task } = (await releaseCall(service, 'revert_release', { id: 1, by: BY })) as {
      task: Task;
    };
    expect(task.total).toBeGreaterThan(2);
    await call('revert_release_step', 1);
    expect(await atlasHidden()).toEqual(HIDDEN);
    expect(await discardTask(service)).toMatchObject({ releaseId: 1, stage: 'discarded' });

    expect(await digests()).toEqual(published);
    expect(await found('nervio')).toEqual(['atlas:p-1']);
    expect(await log()).toEqual([{ id: 1, status: 'published', canRevert: true }]);
    await revertToTheEnd(service, 1, BY);
    expect(await found('nervio')).toEqual([]);
  });

  it('when what writes changed between calls, the steps and the finish refuse and only discarding is left', async () => {
    const atStart = await digests();
    await saveDraft([TWO_AGAIN, THREE, FOUR]);
    await start();
    await call('publish_release_step', 2);
    await db.exec(`alter table draft.notes disable trigger release_note_write;
             update draft.notes set position = position + 1;
             alter table draft.notes enable always trigger release_note_write`);
    await expect(call('publish_release_step', 2)).rejects.toThrow(/publish_release_step: changed/);
    await expect(service('select public.release_task() as r')).resolves.toHaveLength(1);
    await discardTask(service);
    expect(await digests()).toEqual(atStart);
  });

  it('the finish refuses too when the change comes after the last batch', async () => {
    await saveDraft([ONE, TWO, THREE]);
    const { task } = await start();
    let now = task;
    while (now.stage === 'review' || now.stage === 'batches')
      now = await call('publish_release_step', 2);
    await db.exec(`alter table public.notes disable trigger release_note_write;
             alter table public.notes enable always trigger release_note_write`);
    await expect(call('publish_release_finish', 2)).rejects.toThrow(
      /publish_release_finish: changed/,
    );
    await discardTask(service);
    expect(await one('select public.release_task() as r')).toBeNull();
  });

  it('a task is only for its publication and kind, and asks who', async () => {
    await saveDraft([ONE, TWO, THREE]);
    await start();
    await expect(call('publish_release_step', 1)).rejects.toThrow(/publish_release_step: no_task/);
    await expect(call('revert_release_step', 2)).rejects.toThrow(/revert_release_step: no_task/);
    await expect(releaseCall(service, 'publish_release_step', { id: 2 })).rejects.toThrow(
      /publish_release_step: invalid/,
    );
    await discardTask(service);
  });
});

describe('the migration over a database with a publication of the atlas', () => {
  it('leaves it published and undoable: the atlas goes back in batches', async () => {
    db = await createDatabase('content', [], MIGRATION);
    const { bundle, media } = bundleOf(everything());
    await new CloudTarget({ db: serviceRpc(() => db, []), store: memoryStore().store }).save(
      bundle,
      media,
    );
    await service('select public.reset_draft()');
    const before = await digests();
    await saveDraft([ONE, TWO, THREE]);
    await changeAnArticle('Transcripción, segunda parte');
    expect(await publishToTheEnd(service, await request())).not.toHaveProperty('task');

    await applyMigration(db, 'content', MIGRATION);
    await batchSize(2);
    expect(await q('select * from public.draft_drift()')).toEqual([]);
    expect(await log()).toEqual([{ id: 1, status: 'published', canRevert: true }]);
    expect(await found('mesonefros')).toEqual(['embrio:p-3']);

    const started = (await releaseCall(service, 'revert_release', { id: 1, by: BY })) as {
      task: Task;
    };
    const { steps } = await stepsHidden('revert_release_step', 1, started.task);
    expect(steps).toBeGreaterThan(2);
    await call('revert_release_finish', 1);
    expect(await digests()).toEqual(before);
    expect(await found('mesonefros')).toEqual([]);
  });
});

describe('the review of the atlas', () => {
  it('writes the plan over several calls, nothing visible meanwhile, as publishing at once would', async () => {
    await saveDraft([TWO_AGAIN, THREE, FOUR]);
    const before = await digests();
    const started = await start();
    const expected = await q(
      `select table_name, op, key, before from (
         select 'plates' as table_name, 'insert' as op, jsonb_build_object('id', d.id) as key, null::jsonb as before
           from draft.plates d where not exists (select from public.plates p where p.id = d.id)
         union all
         select 'plates', 'update', jsonb_build_object('id', p.id), to_jsonb(p)
           from public.plates p join draft.plates d on d.id = p.id where to_jsonb(p) is distinct from to_jsonb(d)
         union all
         select 'plates', 'delete', jsonb_build_object('id', p.id), to_jsonb(p)
           from public.plates p where not exists (select from draft.plates d where d.id = p.id)
         union all
         select 'plate_terms', 'insert', jsonb_build_object('plate_id', d.plate_id, 'ord', d.ord), null
           from draft.plate_terms d
          where not exists (select from public.plate_terms p where p.plate_id = d.plate_id and p.ord = d.ord)
         union all
         select 'plate_terms', 'update', jsonb_build_object('plate_id', p.plate_id, 'ord', p.ord), to_jsonb(p)
           from public.plate_terms p join draft.plate_terms d on d.plate_id = p.plate_id and d.ord = p.ord
          where to_jsonb(p) is distinct from to_jsonb(d)
         union all
         select 'plate_terms', 'delete', jsonb_build_object('plate_id', p.plate_id, 'ord', p.ord), to_jsonb(p)
           from public.plate_terms p
          where not exists (select from draft.plate_terms d where d.plate_id = p.plate_id and d.ord = p.ord)) x
        order by table_name, op, key::text`,
    );
    let task = started.task;
    let reviews = 0;
    while (task.stage === 'review') {
      task = await call('publish_release_step', 2);
      reviews += 1;
      expect(await digests()).toEqual(before);
      expect(await atlasHidden()).toEqual(HIDDEN);
    }
    expect(reviews).toBeGreaterThan(1);
    expect(task).toMatchObject({ stage: 'batches', done: 0 });
    const plan = await q(
      `select table_name, op, key, before from public.release_changes
        where release_id = 2 and table_name in ('plates', 'plate_terms') order by table_name, op, key::text`,
    );
    expect(plan).toEqual(expected);
    expect(task.total).toBe(
      (
        await q<{ n: number }>(
          'select count(*)::int as n from public.release_changes where release_id = 2',
        )
      )[0]!.n,
    );
  });

  it('a plan not written yet is discarded in batches too, and the publication before stays undoable', async () => {
    await saveDraft([TWO_AGAIN, THREE, FOUR]);
    let task = (await start()).task;
    while (task.stage === 'review') task = await call('publish_release_step', 2);
    expect(task.total).toBeGreaterThan(8);
    const first = await call('publish_release_discard', 2);
    expect(first).toMatchObject({ stage: 'discarding' });
    expect(await discardTask(service)).toMatchObject({ stage: 'discarded' });
    expect(
      await q('select count(*)::int as n from public.release_changes where release_id = 2'),
    ).toEqual([{ n: 0 }]);
    expect(await log()).toEqual([{ id: 1, status: 'published', canRevert: true }]);
    expect(await found('nervio')).toEqual(['atlas:p-1']);
  });
});

describe('the migration over a draft with changes that are not published', () => {
  const mirrored = async () =>
    (
      await q<{ name: string }>(
        `select name from public.draft_mirror() where kind = 'table' order by name`,
      )
    ).map((r) => r.name);
  /** Every row of every table the draft copies, and where its sequences go on. */
  async function rows(schema: 'public' | 'draft') {
    const out: Record<string, string> = {};
    for (const t of await mirrored()) {
      out[t] = (
        await q<{ r: string }>(
          `select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text), '[]')::text as r from ${schema}.${t} x`,
        )
      )[0]!.r;
    }
    return out;
  }
  const sequences = () =>
    q(
      `select sequencename, last_value from pg_catalog.pg_sequences where schemaname = 'draft' order by 1`,
    );
  const fingerprint = () => one<string>('select public.release_fingerprint() as r');

  /**
   * As the cloud is: the plates migration applied, a publication without atlas, the atlas imported to the draft. Plus
   * a content table with an identity, and sequences of the draft gone further than public's.
   */
  async function withAtlasNotPublished() {
    db = await createDatabase('content', [], MIGRATION);
    const { bundle, media } = bundleOf(everything());
    await new CloudTarget({ db: serviceRpc(() => db, []), store: memoryStore().store }).save(
      bundle,
      media,
    );
    await service('select public.reset_draft()');
    await db.exec(`create table public.glossary (id bigint generated always as identity primary key, term text);
      revoke all on public.glossary from anon, authenticated;
      select public.rebuild_draft();`);
    await changeAnArticle('Transcripción, segunda parte');
    await publishToTheEnd(service, await request());
    await saveDraft([ONE, TWO, THREE]);
    await changeAnArticle('Transcripción, tercera parte');
    await q(`insert into draft.glossary (term) values ('uno'), ('dos')`);
    await q(`select nextval('draft.anki_card_change_seq')`);
    expect(await q('select tbl from public.draft_pending_changes()')).toEqual(
      expect.arrayContaining(
        ['glossary', 'notes', 'plate_terms', 'plates'].map((tbl) => ({ tbl })),
      ),
    );
  }

  it('keeps the draft row by row, and the atlas publishes in batches after it', async () => {
    await withAtlasNotPublished();
    const draft = { rows: await rows('draft'), sequences: await sequences() };
    const was = { digests: await digests('draft'), fingerprint: await fingerprint() };
    const pending = await q('select * from public.draft_pending_changes()');

    await applyMigration(db, 'content', MIGRATION);
    expect(await rows('draft')).toEqual(draft.rows);
    expect(await sequences()).toEqual(draft.sequences);
    expect(await digests('draft')).toEqual(was.digests);
    expect(await q('select * from public.draft_pending_changes()')).toEqual(pending);
    expect(await q('select * from public.draft_drift()')).toEqual([]);
    expect(await q('select count(*)::int as n from public.release_fingerprint_cache')).toEqual([
      { n: 0 },
    ]);
    expect(await fingerprint()).toBe(was.fingerprint);
    expect(await q(`select to_regnamespace('draft_kept') as r`)).toEqual([{ r: null }]);
    expect(await found('mesonefros')).toEqual([]);

    await batchSize(2);
    expect(await publishToTheEnd(service, await request())).toMatchObject({ id: 2 });
    expect(await found('mesonefros')).toEqual(['embrio:p-3']);
    expect(await digests()).toEqual(was.digests);
    expect(await rows('public')).toEqual(await rows('draft'));
    expect(await log()).toEqual([
      { id: 2, status: 'published', canRevert: true },
      { id: 1, status: 'published', canRevert: false },
    ]);
  });

  it('stops, and leaves everything as it was, when a table changed its columns or the migration wrote content', async () => {
    await withAtlasNotPublished();
    const draft = await rows('draft');
    for (const [before, why] of [
      ['alter table public.plates add column note text', /\(the columns of plates changed\)/],
      [
        'alter table public.plate_terms alter column ord type bigint',
        /\(the columns of plate_terms changed\)/,
      ],
      [
        `update public.semesters set name = name where number = 1`,
        /\(this transaction wrote content, and the draft would take it back\)/,
      ],
      [
        `alter table public.semesters rename to semesters_old;
         create table public.semesters (like public.semesters_old including all);
         insert into public.semesters select * from public.semesters_old;
         update public.semesters set name = name || ' (nuevo)';
         drop table public.semesters_old cascade;`,
        /\(the writes to public\.semesters are not seen/,
      ],
    ] as const) {
      await db.exec('begin');
      await db.exec(before);
      const error = await applyMigration(db, 'content', MIGRATION).then(
        () => null,
        (e: unknown) => e as Error,
      );
      await db.exec('rollback');
      expect(error?.message, before).toMatch(
        /^rebuild_draft: the draft has changes that are not published \(.*plate_terms.*\) and cannot be kept/,
      );
      expect(error?.message, before).toMatch(why);
    }
    expect(await rows('draft')).toEqual(draft);
    expect(await q(`select to_regclass('public.release_tasks') as r`)).toEqual([{ r: null }]);
  });

  it('locks every table of the draft before reading it, so that an import that has not committed is not lost', async () => {
    await withAtlasNotPublished();
    await applyMigration(db, 'content', MIGRATION);
    const tables = (
      await q<{ relname: string }>(
        `select relname from pg_catalog.pg_class where relnamespace = 'draft'::regnamespace and relkind in ('r', 'p')
          order by 1`,
      )
    ).map((r) => r.relname);
    // (one connection: what the draft's tables hold when rebuild_draft() starts reading them)
    await db.exec('begin');
    await db.exec(`create or replace function public.draft_pending_changes()
      returns table (tbl text, rows bigint) language plpgsql set search_path = '' as $$
      begin
        raise exception 'held: %', (
          select string_agg(c.relname, ',' order by c.relname)
            from pg_catalog.pg_locks l join pg_catalog.pg_class c on c.oid = l.relation
           where l.pid = pg_catalog.pg_backend_pid() and l.mode = 'ShareLock'
             and c.relnamespace = 'draft'::regnamespace);
      end $$`);
    const error = await q('select public.rebuild_draft()').then(
      () => null,
      (e: unknown) => (e as Error).message,
    );
    await db.exec('rollback');
    expect(error).toBe(`held: ${tables.join(',')}`);
  });

  it('with nothing to keep, the draft is public again, as always', async () => {
    db = await createDatabase('content', [], MIGRATION);
    const { bundle, media } = bundleOf(everything());
    await new CloudTarget({ db: serviceRpc(() => db, []), store: memoryStore().store }).save(
      bundle,
      media,
    );
    await service('select public.reset_draft()');
    await saveDraft([ONE, TWO]);
    await publishToTheEnd(service, await request());
    expect(await q('select * from public.draft_pending_changes()')).toEqual([]);

    await applyMigration(db, 'content', MIGRATION);
    expect(await rows('draft')).toEqual(await rows('public'));
    expect(await q('select * from public.draft_drift()')).toEqual([]);
    expect(await found('nervio')).toEqual(['atlas:p-1']);
  });
});
