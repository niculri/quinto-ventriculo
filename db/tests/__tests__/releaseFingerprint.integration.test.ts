// The fingerprint release_fingerprint() keeps: always the one computed from scratch, after any write to public or the
// draft, in the same transaction or not, and never kept while a table does not say when it is written.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { CloudTarget } from '@qv/importer';
import type { MediaStore } from '@qv/importer';
import { everything, serviceRpc } from '../helpers/importFixtures';
import { saveParts } from '../helpers/content';
import { createDatabase, closeAfterEachTest } from '../pglite';
import { queriesOn } from '../helpers/queries';

closeAfterEachTest();

let db: PGlite;
const store: MediaStore = { has: async () => true, put: async () => {} };
const published = new CloudTarget({ db: serviceRpc(() => db, []), store });
const { q, service } = queriesOn(() => db);

const fingerprint = async () =>
  (await service<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
const fresh = async () =>
  (
    await q<{ r: string }>(
      `select public.release_digests_fingerprint(public.release_digests('public'), public.release_digests('draft')) as r`,
    )
  )[0]!.r;
const kept = async () =>
  (
    await q<{ fp: string; snap: string }>(
      'select fingerprint as fp, snap::text from public.release_fingerprint_cache',
    )
  )[0];
const writes = async () =>
  (await q<{ n: number }>('select count(*)::int as n from public.release_writes'))[0]!.n;

beforeEach(async () => {
  db = await createDatabase('content');
  await saveParts(published, everything());
  await q('select public.reset_draft()');
});

describe('the fingerprint kept', () => {
  it('is kept once, given back without computing it again, and forgets the writes it already saw', async () => {
    const fp = await fingerprint();
    expect(fp).toBe(await fresh());
    const first = await kept();
    expect(first?.fp).toBe(fp);
    expect(await writes()).toBe(0);
    expect(await fingerprint()).toBe(fp);
    expect(await kept()).toEqual(first);
  });

  it('is computed again after each write to the draft or to public, and is the one from scratch', async () => {
    const steps = [
      `update draft.courses set name = name || ' (borrador)'`,
      `update public.courses set position = position + 1`,
      `delete from draft.quiz_questions where true`,
      `truncate draft.anki_browse_indexes`,
      `insert into draft.semesters select number + 100, name || ' x' from public.semesters limit 0`,
      'select public.reset_draft()',
      'select public.rebuild_draft()',
    ];
    let before = await fingerprint();
    for (const sql of steps) {
      await q(sql);
      const after = await fingerprint();
      expect(after, sql).toBe(await fresh());
      if (!sql.includes('limit 0'))
        expect(after === before, sql).toBe(sql.includes('rebuild_draft'));
      before = after;
    }
  });

  it('sees the writes of its own transaction, and forgets them if they are undone', async () => {
    const start = await fingerprint();
    await q('begin');
    await q(`update draft.courses set name = name || ' (borrador)'`);
    const inside = (await q<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
    expect(inside).not.toBe(start);
    expect(inside).toBe(await fresh());
    await q('rollback');
    expect(await fingerprint()).toBe(start);

    await q('begin');
    expect((await q<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r).toBe(start);
    await q(`update public.courses set position = position + 1`);
    const after = (await q<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
    expect(after).not.toBe(start);
    expect(after).toBe(await fresh());
    await q('commit');
    expect(await fingerprint()).toBe(after);
  });

  it('is not kept in a transaction that already wrote, nor in a read-only one', async () => {
    await q('delete from public.release_fingerprint_cache where true');
    await q('begin');
    await q(`update draft.courses set name = name || ' (borrador)'`);
    await q('select public.release_fingerprint()');
    expect(await kept()).toBeUndefined();
    await q('commit');

    await q('begin read only');
    expect((await q<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r).toBe(
      await fresh(),
    );
    expect(await kept()).toBeUndefined();
    await q('commit');
  });

  it('kept by a transaction that writes after keeping it, is computed again inside it', async () => {
    await q('delete from public.release_fingerprint_cache where true');
    await q('begin');
    const start = (await q<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
    expect((await kept())?.fp).toBe(start);
    await q(`update draft.courses set name = name || ' (borrador)'`);
    const after = (await q<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
    expect(after).not.toBe(start);
    expect(after).toBe(await fresh());
    await q('commit');
    expect(await fingerprint()).toBe(after);
  });

  it('reset_draft() and rebuild_draft() write down their own transaction, and leave the triggers always on', async () => {
    for (const fn of ['reset_draft', 'rebuild_draft']) {
      await q('begin');
      await q(`select public.${fn}()`);
      expect(
        await q(
          'select count(*)::int as n from public.release_writes where xid = pg_current_xact_id()',
        ),
        fn,
      ).toEqual([{ n: 1 }]);
      await q('commit');
      expect(await q('select * from public.release_watch_gaps()'), fn).toEqual([]);
    }
  });

  it('a write under session_replication_role = replica still counts', async () => {
    const start = await fingerprint();
    await q('set session_replication_role = replica');
    await q(`update draft.courses set name = name || ' (borrador)'`);
    await q('reset session_replication_role');
    const after = await fingerprint();
    expect(after).not.toBe(start);
    expect(after).toBe(await fresh());
  });

  it('a snapshot kept from after this database (a restored copy) is thrown away', async () => {
    await fingerprint();
    await q(
      `update public.release_fingerprint_cache set snap = '4000000000:4000000000:', fingerprint = repeat('0', 32)
        where true`,
    );
    expect(await fingerprint()).toBe(await fresh());
    expect(await kept()).toBeUndefined();
    expect(await fingerprint()).toBe(await fresh());
    expect((await kept())?.fp).toBe(await fresh());
  });

  it('is not kept in repeatable read, and counts only for the same settings', async () => {
    await q('delete from public.release_fingerprint_cache where true');
    await q('begin isolation level repeatable read');
    expect((await q<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r).toBe(
      await fresh(),
    );
    expect(await kept()).toBeUndefined();
    await q('commit');

    const iso = await fingerprint();
    const key = (
      await q<{ k: string }>('select digest_key as k from public.release_fingerprint_cache')
    )[0]!.k;
    await q(`set datestyle = 'SQL, DMY'`);
    expect(await fingerprint()).toBe(await fresh());
    expect(
      (await q<{ k: string }>('select digest_key as k from public.release_fingerprint_cache'))[0]!
        .k,
    ).not.toBe(key);
    await q('reset datestyle');
    expect(await fingerprint()).toBe(iso);
  });

  it('service_role neither reads nor writes what it keeps', async () => {
    await expect(service('delete from public.release_writes where true')).rejects.toThrow(
      /permission denied/,
    );
    await expect(service('select * from public.release_fingerprint_cache')).rejects.toThrow(
      /permission denied/,
    );
    await expect(service('select public.release_watch()')).rejects.toThrow(/permission denied/);
  });

  it.each([
    [
      'turned off for all of the user triggers and on again, then release_watch()',
      'alter table draft.courses disable trigger user',
      'alter table draft.courses enable trigger user; select public.release_watch()',
    ],
    [
      'turned off by name and on again by hand',
      'alter table draft.courses disable trigger release_note_write',
      'alter table draft.courses enable always trigger release_note_write',
    ],
    [
      'dropped and made again',
      'drop trigger release_note_write on draft.courses',
      'select public.release_watch()',
    ],
  ])('a write while the trigger was %s still counts', async (_what, off, on) => {
    const start = await fingerprint();
    await db.exec(off);
    await q(`update draft.courses set name = name || ' (borrador)'`);
    await db.exec(on);
    const after = await fingerprint();
    expect(after).not.toBe(start);
    expect(after).toBe(await fresh());
  });

  it('is not kept while a table has no trigger, and draft_drift() says which', async () => {
    await q('delete from public.release_fingerprint_cache where true');
    await q('drop trigger release_note_write on draft.notes');
    expect(await q('select * from public.draft_drift()')).toEqual([
      {
        object: 'guard',
        name: 'draft.notes',
        problem:
          'release_fingerprint() would not know when it is written: run public.release_watch()',
      },
    ]);
    await q(`update draft.notes set title = title || ' (borrador)' where true`);
    expect(await fingerprint()).toBe(await fresh());
    expect(await kept()).toBeUndefined();

    await q('select public.release_watch()');
    expect(await q('select * from public.draft_drift()')).toEqual([]);
    expect(await fingerprint()).toBe(await fresh());
    expect(await kept()).toBeDefined();
  });

  it('is computed again when what it reads changes without a row written (a column added by a migration)', async () => {
    const start = await fingerprint();
    await q(`alter table public.courses add column note text not null default 'x'`);
    await q('select public.rebuild_draft()');
    const after = await fingerprint();
    expect(after).not.toBe(start);
    expect(after).toBe(await fresh());

    await q('begin');
    await q(`alter table public.semesters add column note text not null default 'x'`);
    await q(`alter table draft.semesters add column note text not null default 'x'`);
    expect((await q<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r).toBe(
      await fresh(),
    );
    await q('rollback');
  });

  it('a new table of public gets its trigger with the migration that adds it', async () => {
    await q(`create table public.extra_things (id text primary key)`);
    await q('select public.rebuild_draft()');
    expect(await q('select * from public.release_watch_gaps()')).toEqual([]);
    const fp = await fingerprint();
    await q(`insert into draft.extra_things values ('a')`);
    const after = await fingerprint();
    expect(after).not.toBe(fp);
    expect(after).toBe(await fresh());
  });
});
