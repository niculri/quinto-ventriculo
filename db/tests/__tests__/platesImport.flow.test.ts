// «Atlas anatomía» through the importer's CloudPlates: incremental, what goes, the vocabulary, the draft and
// publishing, and that nobody but the service role reads it.
import type { PGlite } from '@electric-sql/pglite';
import { CloudPlates, CloudTarget } from '@qv/importer';
import type { ImportedPlate } from '@qv/importer';
import { beforeEach, describe, expect, it } from 'vitest';
import { bundleOf, everything, serviceRpc } from '../helpers/importFixtures';
import {
  VOCABULARY,
  labeled,
  mediaOf,
  memoryStore,
  platesBundle,
  platesTarget,
} from '../helpers/plates';
import { queriesOn } from '../helpers/queries';
import { asUser, closeAfterEachTest, createDatabase } from '../pglite';

closeAfterEachTest();

let db: PGlite;
const { q, service } = queriesOn(() => db);
const calls: { fn: string; args: Record<string, unknown> }[] = [];

const ONE = labeled('atlas:p-1', 'Lámina uno', ['Nervio frénico', 'Diente canino']);
const TWO = labeled('atlas:p-2', 'Lámina dos', ['Dientes', 'Arteria carótida común']);
const THREE = labeled('embrio:p-3', 'Embrión', ['Mesonefros']);

const found = async (query: string, schema = 'public') =>
  (
    await service<{ r: { plates: { id: string }[] } }>(`select ${schema}.search_plates($1) as r`, [
      query,
    ])
  )[0]!.r.plates.map((p) => p.id);

async function save(
  plates: ImportedPlate[],
  schema: 'public' | 'draft' = 'public',
  vocabulary = VOCABULARY,
) {
  const { store, stored } = memoryStore();
  calls.length = 0;
  const bundle = platesBundle(plates, vocabulary);
  const report = await platesTarget(() => db, schema, store, calls).save(bundle, mediaOf(bundle));
  return { report, stored, names: calls.map((c) => c.fn) };
}

beforeEach(async () => {
  db = await createDatabase('content');
});

describe('importing the plates', () => {
  it('writes the plates, their images first, and then makes them searchable a book at a time', async () => {
    const { report, stored, names } = await save([ONE, TWO, THREE]);
    expect(names).toEqual([
      'plate_import_state',
      'save_plate_catalog',
      'save_plates',
      'save_plates',
      'prune_plates',
      'refresh_plate_words',
      'index_plate_terms',
      'index_plate_terms',
    ]);
    expect(calls.filter((c) => c.fn === 'index_plate_terms').map((c) => c.args)).toEqual([
      { book_id: 'atlas' },
      { book_id: 'embrio' },
    ]);
    expect(report).toMatchObject({
      unchanged: 0,
      removed: 0,
      catalogChanged: true,
      termsRefreshed: 5,
      mediaUploaded: 6,
    });
    expect(report.changed).toEqual(['atlas:p-1', 'atlas:p-2', 'embrio:p-3']);
    expect([...stored.keys()].every((k) => /^plates\/[0-9a-f]{32}\.webp$/.test(k))).toBe(true);
    expect(
      await q('select count(*)::int as n from public.plate_terms where words is null'),
    ).toEqual([{ n: 0 }]);
    expect(await found('dientes')).toEqual(['atlas:p-2', 'atlas:p-1']);
  });

  it('again without changes: two calls, nothing written, no image', async () => {
    await save([ONE, TWO, THREE]);
    const before = await q('select xmin::text as x from public.plate_terms order by plate_id, ord');
    const { report, names } = await save([ONE, TWO, THREE]);
    expect(names).toEqual(['plate_import_state', 'prune_plates']);
    expect(report).toMatchObject({
      changed: [],
      unchanged: 3,
      removed: 0,
      termsRefreshed: 0,
      mediaUploaded: 0,
    });
    expect(
      await q('select xmin::text as x from public.plate_terms order by plate_id, ord'),
    ).toEqual(before);
  });

  it('a changed plate: only it and its images', async () => {
    await save([ONE, TWO, THREE]);
    const changed = labeled('atlas:p-2', 'Lámina dos', ['Dientes', 'Arteria carótida interna']);
    const { report, names } = await save([ONE, changed, THREE]);
    // («interna» is a new word: the titles' singulars may change, in every book)
    expect(names).toEqual([
      'plate_import_state',
      'save_plates',
      'prune_plates',
      'refresh_plate_words',
      'index_plate_terms',
      'index_plate_terms',
    ]);
    expect(report).toMatchObject({ changed: ['atlas:p-2'], unchanged: 2, mediaUploaded: 2 });
    expect(await found('carótida interna')).toEqual(['atlas:p-2']);
    expect(await found('carótida común')).toEqual([]);
  });

  it('what leaves goes, with its terms, its book when it has no plate, and the singulars it gave', async () => {
    await save([ONE, TWO, THREE]);
    const { report } = await save([TWO]);
    expect(report).toMatchObject({ removed: 2 });
    expect(await q('select count(*)::int as n from public.plate_terms')).toEqual([{ n: 2 }]);
    // «diente» was only in the plate that left: «dientes» has no singular of its own now.
    expect(await q(`select root from public.plate_words where word = 'dientes'`)).toEqual([
      { root: 'dient' },
    ]);
    expect(await found('dientes')).toEqual(['atlas:p-2']);
  });

  it('another vocabulary normalizes every term again', async () => {
    await save([ONE, TWO, THREE]);
    const withSynonym = {
      ...VOCABULARY,
      synonyms: [...VOCABULARY.synonyms, ['frenico', 'diafragmatico']] as [string, string][],
    };
    const { names } = await save(
      [ONE, labeled('atlas:p-2', 'Lámina dos', ['Nervio diafragmático']), THREE],
      'public',
      withSynonym,
    );
    expect(names).toContain('save_plate_catalog');
    expect(calls.filter((c) => c.fn === 'normalize_plate_terms').map((c) => c.args)).toEqual([
      { book_id: 'atlas' },
      { book_id: 'embrio' },
    ]);
    expect(await found('nervio frénico')).toEqual(['atlas:p-1', 'atlas:p-2']);
  });

  it('a few thousand terms of one book per call, in order: normalize, the words, the singulars', async () => {
    await save([ONE, TWO, THREE]);
    await q('update public.plate_terms set norm = null, words = null, heads = null');
    const step = async (sql: string) => (await service<{ r: unknown }>(sql))[0]!.r;
    await expect(step('select public.refresh_plate_words() as r')).rejects.toThrow(
      /not normalized yet/,
    );
    expect(await step(`select public.normalize_plate_terms('atlas', 3) as r`)).toEqual({
      written: 3,
      left: 1,
    });
    expect(await step(`select public.normalize_plate_terms('atlas', 3) as r`)).toEqual({
      written: 1,
      left: 0,
    });
    expect(await step(`select public.normalize_plate_terms('embrio') as r`)).toEqual({
      written: 1,
      left: 0,
    });
    expect(await step('select public.refresh_plate_words() as r')).toEqual({
      words: 0,
      books: ['atlas', 'embrio'],
    });
    expect(await found('nervio frénico')).toEqual([]);
    expect(await step(`select public.index_plate_terms('atlas', 3) as r`)).toEqual({
      written: 3,
      left: 1,
    });
    expect(await step(`select public.index_plate_terms('atlas', 3) as r`)).toEqual({
      written: 1,
      left: 0,
    });
    expect(await found('nervio frénico')).toEqual(['atlas:p-1']);
    await q(
      `update public.plate_terms set norm = 'nervio inventado', words = null where plate_id = 'embrio:p-3'`,
    );
    await expect(step(`select public.index_plate_terms('embrio') as r`)).rejects.toThrow(
      /not up to date/,
    );
  });

  it('refuses what is not a plate', async () => {
    const { store } = memoryStore();
    const bundle = platesBundle([ONE]);
    bundle.plates[0] = { ...ONE, bookId: 'otro', hash: 'x' };
    await expect(
      platesTarget(() => db, 'public', store).save(bundle, mediaOf(bundle)),
    ).rejects.toThrow(/save_plates/);
    const many = await service<{ r: unknown }>(
      `select public.save_plates((select jsonb_agg(x) from generate_series(1, 501) x)) as r`,
    ).catch((e: unknown) => String(e));
    expect(many).toMatch(/at most 500/);
    await expect(service(`select public.prune_plates('{}'::jsonb)`)).rejects.toThrow(/keep needs/);
    await expect(service(`select public.save_plate_catalog('{}'::jsonb)`)).rejects.toThrow(
      /books and a vocabulary/,
    );
  });
});

describe('the draft and publishing', () => {
  const publishDraft = async () => {
    const fp = (await service<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
    for (const mark of ['phone', 'answers']) {
      await service('select public.set_release_mark($1, $2, true, $3)', [fp, mark, 'dueño']);
    }
    return (
      await service<{ r: { id: number } }>('select public.publish_release($1::jsonb) as r', [
        {
          fingerprint: fp,
          title: 'Cambios del sitio',
          schemaVersion: 1,
          checks: { blocking: 0, ready: true, warnings: [] },
          by: 'dueno@ug.uchile.cl',
        },
      ])
    )[0]!.r;
  };

  beforeEach(async () => {
    const { store } = memoryStore();
    const { bundle, media } = bundleOf(everything());
    await new CloudTarget({ db: serviceRpc(() => db, []), store }).save(bundle, media);
    await service('select public.reset_draft()');
  });

  it('importing to the draft changes nothing the students see; publishing does, and undoing takes it back', async () => {
    await save([ONE, TWO, THREE], 'draft');
    expect(await found('nervio frénico')).toEqual([]);
    expect(await found('nervio frénico', 'draft')).toEqual(['atlas:p-1']);
    expect(
      (await service<{ r: unknown }>('select public.release_plate_changes() as r'))[0]!.r,
    ).toEqual({
      added: 3,
      changed: 0,
      removed: 0,
      books: 2,
      vocabulary: true,
      pendingTerms: 0,
      pendingPlates: 0,
      unusedWords: 0,
    });
    const release = await publishDraft();
    expect(await found('nervio frénico')).toEqual(['atlas:p-1']);
    expect(await q('select * from public.draft_pending_changes()')).toEqual([]);
    expect(
      (await service<{ r: { added: number } }>('select public.release_plate_changes() as r'))[0]!.r
        .added,
    ).toBe(0);
    await service('select public.revert_release($1::jsonb)', [
      { id: release.id, by: 'dueno@ug.uchile.cl' },
    ]);
    expect(await found('nervio frénico')).toEqual([]);
    expect(await q('select count(*)::int as n from public.plate_words')).toEqual([{ n: 0 }]);
    expect(await q('select * from public.draft_drift()')).toEqual([]);
  });

  it('an import that stops before the end: its terms are not found, the review says so and publishing waits', async () => {
    const { store } = memoryStore();
    const bundle = platesBundle([ONE, TWO, THREE]);
    const stopped = serviceRpc(() => db, [], 'draft');
    const target = new CloudPlates({
      db: {
        rpc: (fn, args) =>
          fn === 'refresh_plate_words'
            ? Promise.resolve({ data: null, error: { message: 'timeout' } })
            : stopped.rpc(fn, args),
      },
      store,
    });
    await expect(target.save(bundle, mediaOf(bundle))).rejects.toThrow(/refresh_plate_words/);
    expect(await found('nervio frénico', 'draft')).toEqual([]);
    expect(
      (await service<{ r: unknown }>('select public.release_plate_changes() as r'))[0]!.r,
    ).toMatchObject({ added: 3, pendingTerms: 5, pendingPlates: 3 });
    await expect(publishDraft()).rejects.toThrow(/publish_release: plates/);
    const { names } = await save([ONE, TWO, THREE], 'draft');
    expect(names).toEqual([
      'plate_import_state',
      'prune_plates',
      'refresh_plate_words',
      'index_plate_terms',
      'index_plate_terms',
    ]);
    expect(await found('nervio frénico', 'draft')).toEqual(['atlas:p-1']);
    await publishDraft();
    expect(await found('nervio frénico')).toEqual(['atlas:p-1']);
  });

  it('an import that removes plates and stops before the words: the next one brings them up to date', async () => {
    await save([ONE, TWO, THREE], 'draft');
    const { store } = memoryStore();
    const bundle = platesBundle([ONE]);
    const stopped = serviceRpc(() => db, [], 'draft');
    const target = new CloudPlates({
      db: {
        rpc: (fn, args) =>
          fn === 'refresh_plate_words'
            ? Promise.resolve({ data: null, error: { message: 'timeout' } })
            : stopped.rpc(fn, args),
      },
      store,
    });
    await expect(target.save(bundle, mediaOf(bundle))).rejects.toThrow(/refresh_plate_words/);
    expect(
      (await service<{ r: unknown }>('select public.release_plate_changes() as r'))[0]!.r,
    ).toMatchObject({ pendingTerms: 0, pendingPlates: 1, unusedWords: 5 });
    await expect(publishDraft()).rejects.toThrow(/publish_release: plates/);
    const { names } = await save([ONE], 'draft');
    expect(names).toEqual([
      'plate_import_state',
      'prune_plates',
      'refresh_plate_words',
      'index_plate_terms',
    ]);
    expect(
      (await service<{ r: unknown }>('select public.release_plate_changes() as r'))[0]!.r,
    ).toMatchObject({ unusedWords: 0 });
    expect(await found('carótida', 'draft')).toEqual([]);
    await publishDraft();
  });

  it('an import cut after removing a plate whose words other plates still use is pending too', async () => {
    const twin = labeled('atlas:p-4', 'Lámina uno', ['Nervio frénico']);
    await save([ONE, twin], 'draft');
    const { store } = memoryStore();
    const bundle = platesBundle([ONE]);
    const stopped = serviceRpc(() => db, [], 'draft');
    const target = new CloudPlates({
      db: {
        rpc: (fn, args) =>
          fn === 'refresh_plate_words'
            ? Promise.resolve({ data: null, error: { message: 'timeout' } })
            : stopped.rpc(fn, args),
      },
      store,
    });
    await expect(target.save(bundle, mediaOf(bundle))).rejects.toThrow(/refresh_plate_words/);
    expect(
      (await service<{ r: unknown }>('select public.release_plate_changes() as r'))[0]!.r,
    ).toMatchObject({ pendingPlates: 1, unusedWords: 0 });
    await expect(publishDraft()).rejects.toThrow(/publish_release: plates/);
    await save([ONE], 'draft');
    expect(
      (await service<{ r: unknown }>('select public.release_plate_changes() as r'))[0]!.r,
    ).toMatchObject({ pendingTerms: 0, pendingPlates: 0, unusedWords: 0 });
    await publishDraft();
  });

  it('a plate that leaves the draft leaves public when it is published', async () => {
    await save([ONE, TWO, THREE], 'draft');
    await publishDraft();
    await save([ONE], 'draft');
    expect(
      (await service<{ r: { removed: number } }>('select public.release_plate_changes() as r'))[0]!
        .r.removed,
    ).toBe(2);
    await publishDraft();
    expect(await q('select id from public.plates')).toEqual([{ id: 'atlas:p-1' }]);
    expect(await found('carótida')).toEqual([]);
    expect(await found('diente')).toEqual(['atlas:p-1']);
  });
});

describe('who reads it', () => {
  it('nobody without the service role: no table, no function', async () => {
    await save([ONE]);
    for (const claims of [
      null,
      { sub: '00000000-0000-4000-8000-000000000001', email: 'a@ug.uchile.cl' },
    ]) {
      for (const sql of [
        'select * from public.plates',
        'select * from public.plate_terms',
        'select * from public.plate_books',
        'select * from public.plate_vocabulary',
        'select * from public.plate_words',
        `select public.search_plates('nervio')`,
        `select public.plate_detail('atlas:p-1')`,
        'select public.plate_books()',
        'select * from draft.plates',
      ]) {
        await expect(
          asUser(db, claims, (tx) => tx.query(sql)),
          sql,
        ).rejects.toThrow(/permission denied/);
      }
    }
  });

  it('the service role through the functions only, not the tables', async () => {
    await save([ONE]);
    await expect(service('select * from public.plates')).rejects.toThrow(/permission denied/);
    expect(await found('nervio')).toEqual(['atlas:p-1']);
  });
});
