// The announcement suggested for the next publication: one at a time (the last saved wins), with the limits of a
// published one, taken away by publishing and by discarding the draft, and only for the service role.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { CloudTarget } from '@qv/importer';
import type { MediaStore } from '@qv/importer';
import { BC, everything, only, serviceRpc } from '../helpers/importFixtures';
import { saveParts } from '../helpers/content';
import { queriesOn } from '../helpers/queries';
import { publishToTheEnd } from '../helpers/releases';
import { asUser, closeAfterEachTest, createDatabase } from '../pglite';

closeAfterEachTest();

let db: PGlite;
const store: MediaStore = { has: async () => true, put: async () => {} };
const draft = new CloudTarget({ db: serviceRpc(() => db, [], 'draft'), store });
const { q, service } = queriesOn(() => db);

type Suggested = { title: string; body: string } | null;
const suggest = async (p: unknown) =>
  (
    await service<{ r: Suggested }>('select public.set_release_announcement($1::jsonb) as r', [p])
  )[0]!.r;
const suggested = async () =>
  (await service<{ r: Suggested }>('select public.release_announcement() as r'))[0]!.r;

async function publish() {
  await saveParts(draft, only(everything(), BC));
  const fp = (await service<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
  for (const mark of ['phone', 'answers']) {
    await service('select public.set_release_mark($1, $2, true, $3)', [fp, mark, 'dueño']);
  }
  await publishToTheEnd(service, {
    fingerprint: fp,
    title: 'Biología celular · Certamen 2',
    schemaVersion: 1,
    checks: { blocking: 0, ready: true, warnings: [] },
    by: 'dueno@ug.uchile.cl',
  });
}

beforeEach(async () => {
  db = await createDatabase('content');
});

describe('the suggested announcement', () => {
  it('there is none until it is saved; the last one saved wins, trimmed', async () => {
    expect(await suggested()).toBeNull();
    expect(await suggest({ title: '  Clases nuevas ', body: ' Tres clases. ' })).toEqual({
      title: 'Clases nuevas',
      body: 'Tres clases.',
    });
    await suggest({ title: 'Otro título', body: '' });
    expect(await suggested()).toEqual({ title: 'Otro título', body: '' });
    expect(await q('select one from public.release_announcement')).toHaveLength(1);
  });

  it('refuses what a published announcement could not be', async () => {
    for (const p of [
      null,
      [],
      { title: '   ', body: '' },
      { title: 'x'.repeat(161), body: '' },
      { title: 'x', body: 'y'.repeat(1001) },
      { title: 'x' },
      { title: 1, body: '' },
    ]) {
      await expect(suggest(p), JSON.stringify(p)).rejects.toThrow(/invalid/);
    }
    expect(await suggest({ title: 'x'.repeat(160), body: 'y'.repeat(1000) })).not.toBeNull();
  });

  it('publishing takes it away; one saved after waits for the next publication', async () => {
    await suggest({ title: 'Clases nuevas', body: '' });
    await publish();
    expect(await suggested()).toBeNull();
    await suggest({ title: 'Lo siguiente', body: '' });
    expect(await suggested()).toEqual({ title: 'Lo siguiente', body: '' });
  });

  it('discarding the draft takes it away', async () => {
    await saveParts(draft, only(everything(), BC));
    await suggest({ title: 'Clases nuevas', body: '' });
    await service('select public.reset_draft()');
    expect(await suggested()).toBeNull();
  });

  it('is outside the draft, and a migration that keeps the draft keeps it', async () => {
    const tables = await q<{ tbl: string }>('select tbl from public.release_tables()');
    expect(tables.map((t) => t.tbl)).not.toContain('release_announcement');
    expect(
      await q(
        `select from pg_tables where schemaname = 'draft' and tablename = 'release_announcement'`,
      ),
    ).toEqual([]);
    await saveParts(draft, only(everything(), BC));
    await suggest({ title: 'Clases nuevas', body: '' });
    await q('select public.rebuild_draft()');
    expect(await suggested()).toEqual({ title: 'Clases nuevas', body: '' });
  });

  it('a student, anon and the service role cannot touch the table; only the service role the functions', async () => {
    await suggest({ title: 'Clases nuevas', body: '' });
    for (const who of [
      { sub: '11111111-1111-4111-8111-1111111111a1', email: 'ana@ug.uchile.cl' },
      null,
    ]) {
      for (const sql of [
        'select * from public.release_announcement',
        `insert into public.release_announcement (title) values ('x')`,
        `select public.set_release_announcement('{"title":"x","body":""}'::jsonb)`,
        'select public.release_announcement()',
      ]) {
        await expect(
          asUser(db, who, (tx) => tx.query(sql)),
          sql,
        ).rejects.toThrow(/permission denied/);
      }
    }
    await expect(service('select * from public.release_announcement')).rejects.toThrow(
      /permission denied/,
    );
    await expect(service('select public.release_announcement_forget()')).rejects.toThrow(
      /permission denied|trigger functions can only be called as triggers/,
    );
  });
});
