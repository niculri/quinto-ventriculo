// The repositories of the content asked to a real database (PGlite).
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { PGlite } from '@qv/db/testing';
import { createDatabase } from '@qv/db/testing';
import { connectionsTo } from '../../../test/connections';
import { supabaseRepository } from '../../supabase/content';
import { supabasePlates } from '../../supabase/plates';
import { supabaseReleaseRepository } from '../../supabase/release';
import { supabaseSiteSettingsRepository } from '../../supabase/settings';
import { supabaseContentVersion } from '../../supabase/contentVersion';
import { SERVICE, databaseOf, quoted } from '../call';
import { postgresContentClient, postgresRawRpc } from '../contentClient';
import { databaseCheck } from '../health';

const SEED = `
insert into semesters values (1, 'Primer semestre');
insert into courses values ('fisica', 1, 'Física', '🧲', 1);
insert into assessments values ('fisica/certamen-1', 'fisica', 'Certamen 1', 1, '2026-11-24');
insert into notes (id, slug, course_id, assessment_id, kind, title, document, hash, code, version, published_at)
values ('AP-F-01', 'fluidos', 'fisica', 'fisica/certamen-1', 'lecture', 'Fluidos',
  '{"html":"<p>Agua</p>","toc":[],"sources":[],"header":{"number":"1","term":"spring","year":2026}}', 'h', 'QV-F-01', 2, '2026-11-01T12:00:00Z');
insert into anki_presets values ('Default', '{}');
insert into anki_decks (id, name, semester, course_id, assessment_id, preset, parent) values
  ('1', 'R', null, null, null, null, null),
  ('2', 'R::Fluidos', 1, 'fisica', 'fisica/certamen-1', 'Default', '1');`;

let db: PGlite;
let asked: ReturnType<typeof connectionsTo>;

beforeAll(async () => {
  db = await createDatabase('content');
  await db.exec(SEED);
  asked = connectionsTo(db);
});

const at = (schema: 'public' | 'draft' = 'public') => {
  const database = databaseOf(asked.connections);
  const client = postgresContentClient(database);
  const raw = postgresRawRpc(database, schema);
  return { database, client, raw, repository: supabaseRepository('', '', schema, client, raw) };
};
const text = async (body: unknown) => new Response(body as BodyInit).text();

describe('the content database asked directly', () => {
  it('gives the catalog, nested, with the decks and the dates as the API writes them', async () => {
    const catalog = await at().repository.catalog();
    expect(catalog.semesters[0]!.courses[0]).toMatchObject({ id: 'fisica', name: 'Física' });
    const assessment = catalog.semesters[0]!.courses[0]!.assessments[0]!;
    expect(assessment.suggestedDate).toBe('2026-11-24');
    expect(assessment.notes[0]).toMatchObject({
      code: 'QV-F-01',
      publishedAt: '2026-11-01T12:00:00.000Z',
      header: { number: '1', term: 'spring', year: 2026 },
    });
    expect(JSON.stringify(catalog)).toContain('R::Fluidos');
  });

  it('gives a note, and null for one that does not exist', async () => {
    const { repository } = at();
    expect(await repository.note('fluidos')).toMatchObject({ html: '<p>Agua</p>', version: 2 });
    expect(await repository.note("x' or true --")).toBeNull();
  });

  it('gives a deck as the database wrote it, and not the root', async () => {
    const { repository } = at();
    expect(JSON.parse(await text(await repository.deckJson('2')))).toMatchObject({ id: '2' });
    expect(await repository.deckJson('1')).toBeNull();
    expect(await repository.quizSectionJson('no', 'no')).toBeNull();
    expect(await repository.quiz('no')).toBeNull();
    expect(await repository.curriculum()).toBeNull();
    expect((await repository.cardChanges(0, 10)).changes).toEqual([]);
    expect(await repository.search('agua', 5, ['fisica'])).toEqual([]);
  });

  it('gives a whole set in its first page and nothing after it, however many rows it has', async () => {
    const { client } = at();
    const first = await client.rpc('anki_deck_tree').range(0, 0);
    expect(first.data!.length).toBeGreaterThan(1);
    expect(await client.rpc('anki_deck_tree').range(1000, 1999)).toEqual({ data: [], error: null });
  });

  it('reads the draft apart from what is published', async () => {
    expect((await at('draft').repository.catalog()).semesters).toEqual([]);
  });

  it('passes a list as a list of the database, and none as null', async () => {
    const { client, raw } = at();
    const plates = supabasePlates('', '', 'public', client, raw);
    const search = { query: 'nervio', subject: null, after: 0, limit: 5, literal: false };
    for (const books of [[], ['netter']]) {
      const found: unknown = JSON.parse(await text(await plates.searchJson({ ...search, books })));
      expect(found).toMatchObject({ query: 'nervio', total: 0 });
    }
    expect(await plates.updating()).toBe(false);
  });

  it('writes the settings, and the content version follows a publication', async () => {
    const { client } = at();
    const settings = supabaseSiteSettingsRepository('', '', client);
    const by = 'dueno@ug.uchile.cl';
    expect((await settings.set({ hideEmptySemesters: true, by })).hideEmptySemesters).toBe(true);
    expect((await settings.get()).updatedBy).toBe(by);
    expect(await supabaseContentVersion(client).current()).toBe('r0.u0');
  });

  it('gives back the refusals of the database with their reason', async () => {
    const { client, raw } = at();
    const releases = supabaseReleaseRepository('', '', client, raw);
    const refused = await releases.revert(99, 'dueno@ug.uchile.cl');
    expect(refused).toMatchObject({ ok: false });
    const r = await client.rpc('nothing_here' as never);
    expect(r.error).toMatchObject({ code: 'PGRST202' });
  });

  it('gives a function the time it says it needs, only for that call', async () => {
    const { database } = at();
    asked.sent.length = 0;
    const spy = vi.spyOn(db, 'query');
    await database.call(SERVICE, 'public', 'release_reading', { reading: 'summary' });
    const timeouts = spy.mock.calls
      .filter(([q]) => q.includes('set_config'))
      .map(([, v]) => v?.[2] as unknown);
    expect(timeouts).toEqual([null, '55s']);
    spy.mockRestore();
    const { rows } = await db.query<{ t: string }>(`select current_setting('statement_timeout') t`);
    expect(rows[0]!.t).toBe('0');
  });

  it('leaves the connection in its own role, also after an error', async () => {
    const { database } = at();
    await expect(database.read(SERVICE, 'select nothing', [])).rejects.toThrow('nothing');
    const { rows } = await db.query<{ r: string }>('select current_role as r');
    expect(rows[0]!.r).toBe('postgres');
    expect(asked.released.at(-1)).toBe(false);
  });

  it('drops a connection that cannot even go back', async () => {
    const released: unknown[] = [];
    const connection = {
      query: () => Promise.reject(new Error('connection lost')),
      release: (broken?: boolean) => released.push(broken),
    };
    const database = databaseOf({ connect: () => Promise.resolve(connection) });
    await expect(database.read(SERVICE, 'select 1', [])).rejects.toThrow('connection lost');
    expect(released).toEqual([true]);
  });

  it('says a table and a column by their name, and nothing else', async () => {
    const { client } = at();
    expect(() => quoted('notes; drop table notes')).toThrow('not a name');
    await expect(async () => client.from('notes').select('a b')).rejects.toThrow('not a column');
    const missing = await client.from('notes').select('nothing').eq('slug', 'x').maybeSingle();
    expect(missing.error).toMatchObject({ code: '42703' });
  });

  it('is well while one of its functions answers', async () => {
    await databaseCheck(at().database, 'site_settings')(new AbortController().signal);
  });
});
