// What «Publicaciones» reads, kept by release_reading(): always what the function behind it answers now, computed once
// between two writes, and only for the service role.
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

const BEHIND = {
  summary: 'release_summary',
  plates: 'release_plate_changes',
  inputs: 'release_check_inputs',
} as const;
type Reading = keyof typeof BEHIND;
const READINGS = Object.keys(BEHIND) as Reading[];

const reading = async (name: Reading) =>
  (await service<{ r: unknown }>('select public.release_reading($1) as r', [name]))[0]!.r;
const now = async (name: Reading) =>
  (await service<{ r: unknown }>(`select public.${BEHIND[name]}() as r`))[0]!.r;
const isKept = async (name: Reading) =>
  (
    await q<{ n: number }>(
      `select count(*)::int as n from public.release_readings r
        where r.reading = $1 and r.snap::text = public.release_kept_snapshot()::text`,
      [name],
    )
  )[0]!.n === 1;
/** Leaves a mark in the answer kept: only a call that gives it back shows it. */
const stamp = () => q(`update public.release_readings set answer = answer || '{"stamp": true}'`);

beforeEach(async () => {
  db = await createDatabase('content');
  await saveParts(published, everything());
  await q('select public.reset_draft()');
});

describe('release_reading()', () => {
  it('gives what the function behind it answers, and keeps it for the next call', async () => {
    for (const name of READINGS) {
      expect(await reading(name), name).toEqual(await now(name));
      expect(await isKept(name), name).toBe(true);
    }
    await stamp();
    for (const name of READINGS) expect(await reading(name), name).toHaveProperty('stamp', true);
  });

  it('is computed again after any write to the draft or to what is published', async () => {
    const writes = [
      `update draft.notes set title = title || ' (nuevo)', version_hash = md5(random()::text)`,
      `update public.courses set position = position + 1`,
      `delete from draft.quiz_questions where true`,
      'select public.reset_draft()',
    ];
    for (const sql of writes) {
      for (const name of READINGS) await reading(name);
      await stamp();
      await q(sql);
      for (const name of READINGS) {
        expect(await reading(name), `${name}: ${sql}`).toEqual(await now(name));
      }
    }
  });

  it('is computed again when a function behind it changes', async () => {
    await reading('plates');
    await stamp();
    await q(`create or replace function public.release_text(html text) returns text language sql immutable
             set search_path to '' as $$ select 'x' || html $$`);
    expect(await reading('plates')).not.toHaveProperty('stamp');
  });

  it('the marks by hand are the ones of now, without computing the summary again', async () => {
    const first = (await reading('summary')) as { fingerprint: string; marks: unknown[] };
    expect(first.marks).toEqual([]);
    await stamp();
    await service('select public.set_release_mark($1, $2, true, $3)', [
      first.fingerprint,
      'phone',
      'dueno@ug.uchile.cl',
    ]);
    const after = (await reading('summary')) as Record<string, unknown>;
    expect(after).toHaveProperty('stamp', true);
    expect(after.marks).toEqual([
      expect.objectContaining({ mark: 'phone', checkedBy: 'dueno@ug.uchile.cl' }),
    ]);
  });

  it('a transaction that already wrote gets the answer with its writes, and keeps nothing', async () => {
    await reading('summary');
    await stamp();
    await q('begin');
    await q(`update draft.courses set name = name || ' (borrador)'`);
    const inside = (
      await q<{ r: { catalog: unknown[] } }>(`select public.release_reading('summary') as r`)
    )[0]!.r;
    expect(inside.catalog.length).toBeGreaterThan(0);
    expect(inside).not.toHaveProperty('stamp');
    await q('rollback');
    expect(await reading('summary')).toHaveProperty('stamp', true);
  });

  it('answers in a read-only transaction, without keeping', async () => {
    await q('begin read only');
    const r = (await q<{ r: unknown }>(`select public.release_reading('plates') as r`))[0]!.r;
    await q('commit');
    expect(r).toEqual(await now('plates'));
    expect(await q('select reading from public.release_readings')).toEqual([]);
  });

  it('an unknown reading is refused, and only the service role can ask', async () => {
    await expect(service(`select public.release_reading('otra')`)).rejects.toThrow(/unknown/);
    await expect(service('select public.release_reading(null)')).rejects.toThrow(/unknown/);
    await expect(service('select * from public.release_readings')).rejects.toThrow(
      /permission denied/,
    );
    for (const role of ['anon', 'authenticated']) {
      await q(`set role ${role}`);
      await expect(q(`select public.release_reading('summary')`)).rejects.toThrow(
        /permission denied/,
      );
      await q('reset role');
    }
  });
});
