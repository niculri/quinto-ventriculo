// The content database's functions and `jsonb` columns that the Worker parses, against their contracts in
// @qv/schema/content: each one is run as the service role on the importer's small content and has to fit.
import type { PGlite } from '@electric-sql/pglite';
import { CloudTarget } from '@qv/importer';
import type { MediaStore } from '@qv/importer';
import { CONTENT_RPC, NoteDocument, NoteTypeTemplates, PresetRows } from '@qv/schema/content';
import type { RpcArgs, RpcResult } from '@qv/schema/database';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { watchTests } from '../helpers/everyTestRan';
import { BC, article, bundleOf, everything, serviceRpc } from '../helpers/importFixtures';
import { labeled, mediaOf, platesBundle, platesTarget } from '../helpers/plates';
import { databaseFrom } from '../migrated';
import { createDatabase } from '../pglite';
import { queriesOn } from '../helpers/queries';

type Name = keyof typeof CONTENT_RPC;

let db: PGlite;
let published: Blob;
const ran = new Set<Name>();
const store: MediaStore = { has: async () => true, put: async () => {} };

const { service } = queriesOn(() => db);

async function argTypes(fn: string) {
  const rows = await service<{ names: string[] | null; types: string }>(
    `select proargnames as names, oidvectortypes(proargtypes) as types
       from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`,
    [fn],
  );
  expect(rows, fn).toHaveLength(1);
  const types = rows[0]!.types ? rows[0]!.types.split(', ') : [];
  return new Map((rows[0]!.names ?? []).map((n, i) => [n, types[i]!]));
}

/** Calls `fn` with named arguments, as PostgREST would, and checks both sides against its contract. */
async function rpc<K extends Name>(fn: K, args: RpcArgs<(typeof CONTENT_RPC)[K]>) {
  const contract = CONTENT_RPC[fn];
  const sent = contract.args.safeParse(args);
  if (!sent.success) throw new Error(`${fn} (arguments): ${sent.error.message}`);
  const types = await argTypes(fn);
  const entries = Object.entries((args ?? {}) as Record<string, unknown>);
  const list = entries.map(([k], i) => `${k} => $${i + 1}::${types.get(k) ?? 'unknown'}`);
  const params = entries.map(([k, v]) => (types.get(k) === 'jsonb' ? JSON.stringify(v) : v));
  const rows = await service<{ r: unknown }>(
    `select public.${fn}(${list.join(', ')}) as r`,
    params,
  );
  const value = rows[0]!.r;
  const got = contract.returns.safeParse(value);
  if (!got.success) throw new Error(`${fn}: ${got.error.message}\n${JSON.stringify(value)}`);
  ran.add(fn);
  return value as RpcResult<(typeof CONTENT_RPC)[K]>;
}

beforeAll(async () => {
  db = await createDatabase('content');
  const target = new CloudTarget({ db: serviceRpc(() => db, []), store });
  const { bundle, media } = bundleOf(everything());
  await target.save(bundle, media);
  await service('select public.reset_draft()');
  published = await db.dumpDataDir('none');
  await db.close();
});

// Releases and takedowns change what the next test would read, so each one gets a copy of the published site.
beforeEach(async () => {
  db = await databaseFrom(published);
});

afterEach(() => db.close());

describe('the content database', () => {
  it('site settings', async () => {
    await rpc('site_settings', undefined);
    await rpc('set_site_settings', { p: { hideEmptySemesters: true, by: 'dueno@ug.uchile.cl' } });
    expect((await rpc('site_settings', undefined)).updatedAt).toEqual(expect.any(String));
    await rpc('set_site_settings', { p: { hiddenCourses: ['fisica'], by: 'dueno@ug.uchile.cl' } });
    expect((await rpc('site_settings', undefined)).hiddenCourses).toEqual(['fisica']);
  });

  it('what the catalog and the student read', async () => {
    expect((await rpc('anki_browse_indexes', undefined)).length).toBeGreaterThan(0);
    expect(await rpc('quiz_detail', { quiz_id: 'practica-bc' })).not.toBeNull();
    expect(await rpc('quiz_detail', { quiz_id: 'no-existe' })).toBeNull();
    expect(await rpc('anki_card', { note_guid: 'bc-1', card_ord: 0 })).not.toBeNull();
    expect(await rpc('anki_card', { note_guid: 'bc-1', card_ord: 9 })).toBeNull();
    await rpc('anki_card_changes_since', { since: 0, max_rows: 10 });
    await rpc('anki_card_changes_since', { since: 0 });
  });

  it("the plates' books", async () => {
    expect(await rpc('plate_books', undefined)).toEqual([]);
  });

  it('the jsonb columns', async () => {
    const docs = await service<{ d: unknown }>('select document as d from public.notes');
    expect(docs.length).toBeGreaterThan(0);
    for (const { d } of docs) expect(NoteDocument.safeParse(d).success).toBe(true);
    const types = await service<{ t: unknown }>(
      'select templates as t from public.anki_note_types',
    );
    for (const { t } of types) expect(NoteTypeTemplates.safeParse(t).success).toBe(true);
    const presets = await service<{ r: unknown }>(
      `select coalesce(jsonb_agg(jsonb_build_object('name', name, 'config', config)), '[]') as r
         from public.anki_presets`,
    );
    expect(PresetRows.safeParse(presets[0]!.r).success).toBe(true);
  });

  it('a release: media, marks, publishing, the log and undoing', async () => {
    const draft = new CloudTarget({ db: serviceRpc(() => db, [], 'draft'), store });
    const p = everything();
    p.notes.push(article('AP-BC-C2-10', BC, 'Núcleo', 3));
    const { bundle, media } = bundleOf(p);
    await draft.save(bundle, media);
    const page = await rpc('release_media', { after_key: null, max_rows: 1 });
    if (page.next) await rpc('release_media', { after_key: page.next, max_rows: 1 });
    const texts = await rpc('release_texts', { after_key: null, max_rows: 1 });
    if (texts.next) await rpc('release_texts', { after_key: texts.next, max_rows: 1 });
    const inputs = await rpc('release_check_inputs', undefined);
    expect(inputs.texts.length).toBeGreaterThan(0);
    const fp = (await service<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
    await rpc('set_release_mark', {
      fingerprint: fp,
      mark: 'phone',
      checked: true,
      checked_by: 'x',
    });
    await rpc('set_release_mark', {
      fingerprint: fp,
      mark: 'answers',
      checked: true,
      checked_by: 'x',
    });
    const started = await rpc('publish_release', {
      p: {
        fingerprint: fp,
        title: 'Biología celular · Certamen 2',
        schemaVersion: 1,
        checks: {
          blocking: 0,
          pending: 0,
          ready: true,
          warnings: [],
          marks: [
            { mark: 'phone', checkedBy: 'x' },
            { mark: 'answers', checkedBy: 'x' },
          ],
        },
        marks: ['phone', 'answers'],
        by: 'dueno@ug.uchile.cl',
      },
    });
    expect(started.task).toMatchObject({ total: 0, stage: 'finish' });
    const done = await rpc('publish_release_finish', {
      p: { id: started.id, by: 'dueno@ug.uchile.cl' },
    });
    const log = await rpc('release_log', { max_rows: 50 });
    expect(log.releases).toHaveLength(1);
    const items = [{ courseId: 'biologia-celular', assessmentId: BC }];
    const by = 'dueno@ug.uchile.cl';
    const saved = await rpc('save_announcement', {
      p: { releaseId: done.id, kind: 'new', title: 'Clase nueva', body: 'b', items, by },
    });
    await rpc('save_announcement', {
      p: { releaseId: null, kind: 'site', title: 'Sitio', body: '', items: [], by },
    });
    const later = new Date(Date.now() + 31 * 60_000).toISOString();
    expect(await rpc('announcements_feed', { at: later, max_rows: 10 })).toHaveLength(2);
    await rpc('announcements_feed', { at: later });
    await rpc('withdraw_announcement', { p: { id: saved.id, by } });
    expect(await rpc('admin_announcements', { max_rows: 10 })).toHaveLength(2);
    await rpc('admin_announcements', {});
    expect(await rpc('revert_release', { p: { id: done.id, by } })).not.toHaveProperty('task');
    await rpc('release_log', {});
  });

  it('a release of the atlas: its batches, discarding them, and undoing it in batches', async () => {
    const bundle = platesBundle([labeled('atlas:p-1', 'Lámina', ['Nervio frénico'])]);
    await platesTarget(() => db, 'draft', store).save(bundle, mediaOf(bundle));
    const fp = (await service<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
    for (const mark of ['phone', 'answers'] as const) {
      await rpc('set_release_mark', { fingerprint: fp, mark, checked: true, checked_by: 'x' });
    }
    const by = 'dueno@ug.uchile.cl';
    const p = {
      fingerprint: fp,
      title: 'Atlas',
      schemaVersion: 1,
      checks: { blocking: 0, pending: 0, ready: true, warnings: [], marks: [] },
      marks: ['phone', 'answers'] as ('phone' | 'answers')[],
      by,
    };
    const first = await rpc('publish_release', { p });
    expect(await rpc('plates_status', undefined)).toEqual({ updating: true });
    expect((await rpc('publish_release_step', { p: { id: first.id, by } })).stage).toBe('batches');
    await rpc('publish_release_step', { p: { id: first.id, by } });
    expect((await rpc('release_task', undefined))?.stage).toBe('finish');
    expect((await rpc('publish_release_discard', { p: { id: first.id, by } })).stage).toBe(
      'discarded',
    );
    expect(await rpc('release_task', undefined)).toBeNull();

    const second = await rpc('publish_release', { p });
    expect(second.task.stage).toBe('review');
    await rpc('publish_release_step', { p: { id: second.id, by } });
    await rpc('publish_release_step', { p: { id: second.id, by } });
    await rpc('publish_release_finish', { p: { id: second.id, by } });
    const undo = await rpc('revert_release', { p: { id: second.id, by } });
    expect(undo).toHaveProperty('task');
    await rpc('revert_release_step', { p: { id: second.id, by } });
    expect((await rpc('revert_release_discard', { p: { id: second.id, by } })).stage).toBe(
      'discarded',
    );
    await rpc('revert_release', { p: { id: second.id, by } });
    await rpc('revert_release_step', { p: { id: second.id, by } });
    await rpc('revert_release_finish', { p: { id: second.id, by } });
    expect(await rpc('plates_status', undefined)).toEqual({ updating: false });
  });

  it('what was taken off the site', async () => {
    await service(
      `select public.unpublish_content('quiz', 'practica-an', 'Prueba', 'dueño', true)`,
    );
    const r = await rpc('unpublish_log_entries', { max_entries: 200 });
    expect(r.entries).toHaveLength(1);
    await rpc('unpublish_log_entries', {});
  });
});

// Every contract was run against the SQL; one test run alone (`-t`) cannot say it.
const everyTestRan = watchTests();
afterAll(() => {
  if (!everyTestRan()) return;
  expect(Object.keys(CONTENT_RPC).filter((n) => !ran.has(n as Name))).toEqual([]);
});
