// The search of «Atlas anatomía» (search_plates) and its import, on a made-up atlas: normalization, plurals, prefixes,
// abbreviations, synonyms, optional and exclusive words, qualifiers, the order, the marks it lights up and the filters.
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { PlateDetail, PlateSearchResponse } from '@qv/schema/plates';
import {
  labeled,
  mediaOf,
  memoryStore,
  plate,
  platesBundle,
  platesTarget,
} from '../helpers/plates';
import { queriesOn } from '../helpers/queries';
import { createDatabase } from '../pglite';

let db: PGlite;
const { service } = queriesOn(() => db);

const PLATES = [
  labeled('atlas:p-1', 'Lámina uno', ['Nervio frénico', 'Arteria carótida común']),
  labeled('atlas:p-2', 'Lámina dos', ['Nervio frénico derecho']),
  labeled('atlas:p-3', 'Lámina tres', ['Ramo del nervio frénico', 'Nervio frénico accesorio']),
  labeled('atlas:p-4', 'Lámina cuatro', ['Músculo temporal', 'Músculo masetero (cortado)']),
  labeled('atlas:p-5', 'Lámina cinco', [
    'Hueso temporal',
    'Apófisis mastoides',
    'Cúbito',
    'Diente canino',
  ]),
  labeled('atlas:p-6', 'Lámina seis', ['Masetero', 'C7', 'Dientes', 'Vértebra C7']),
  labeled('atlas:p-7', 'Nervios del cuello', ['Plexo cervical']),
  plate('atlas:p-8', 'Lámina ocho', {
    marks: [
      { id: 0, kind: 'number', text: '3', box: [0.5, 0.5, 0.02, 0.02] },
      { id: 1, kind: 'caption', text: 'Fig. 8 Nervio frénico', box: [0.1, 0.9, 0.8, 0.05] },
    ],
    terms: [
      { text: 'Nervio frénico', place: 'legend', marks: [0], number: '3' },
      { text: 'Nervio vago', place: 'legend', marks: [], number: '4' },
      { text: 'Fig. 8 Nervio frénico', place: 'caption', marks: [1] },
    ],
  }),
  labeled('embrio:p-10', 'Embrión', ['Saco vitelino', 'Mesonefros']),
  // (a Latin name, as Feneis gives it beside the Spanish one)
  plate('embrio:p-11', 'Lámina once', {
    marks: [{ id: 0, kind: 'label', text: 'Apofisis transversa', box: [0.1, 0.1, 0.3, 0.04] }],
    terms: [{ text: 'Apofisis transversa', place: 'label', marks: [0], lang: 'la' }],
  }),
  labeled('atlas:p-9', 'Lámina nueve', ['Unión de músculo y hueso', 'Apófisis espinosa']),
];

const search = async (query: string, args: Record<string, unknown> = {}) => {
  const rows = await service<{ r: unknown }>(
    'select public.search_plates($1, $2, $3, $4, $5) as r',
    [query, args.books ?? null, args.subject ?? null, args.after ?? 0, args.max ?? 24],
  );
  return PlateSearchResponse.parse(rows[0]!.r);
};
const ids = async (query: string, args: Record<string, unknown> = {}) =>
  (await search(query, args)).plates.map((p) => p.id);
const scores = async (query: string) =>
  Object.fromEntries((await search(query)).plates.map((p) => [p.id, p.score]));
const normalize = async (text: string) =>
  (await service<{ r: string }>('select public.plate_normalize($1) as r', [text]))[0]!.r;

beforeAll(async () => {
  db = await createDatabase('content');
  const bundle = platesBundle(PLATES);
  await platesTarget(() => db, 'public', memoryStore().store).save(bundle, mediaOf(bundle));
});

describe('the normalization', () => {
  it('takes out accents, case, punctuation and the qualifiers, and writes the abbreviations whole', async () => {
    expect(await normalize('N. Frénico,  derecho')).toBe('nervio frenico derecho');
    expect(await normalize('Músculo masetero (cortado y reclinado)')).toBe('musculo masetero');
    expect(await normalize('Músculo pronador, cortado y reclinado, cabeza')).toBe(
      'musculo pronador cabeza',
    );
    expect(await normalize('Vena (abierta)')).toBe('vena abierta');
    expect(await normalize('A. carótida')).toBe('arteria carotida');
  });

  it('writes the older names as the current ones, and a word next to itself once', async () => {
    expect(await normalize('Apófisis estiloides')).toBe('proceso estiloides');
    expect(await normalize('Saco vitelino')).toBe('vesicula umbilical');
    expect(await normalize('Cúbito (ulna)')).toBe('ulna');
  });

  it('applies the synonyms in order: a phrase after the word it has, as the gender of the current name asks', async () => {
    expect(await normalize('Apófisis espinosa')).toBe('proceso espinoso');
    expect(await normalize('Proceso espinoso')).toBe('proceso espinoso');
    expect(await normalize('Apófisis espinosas')).toBe('proceso espinosas');
  });
});

describe('the search', () => {
  it('a label as it is, then one that starts with it, then one that has it', async () => {
    expect(await scores('nervio frénico')).toEqual({
      'atlas:p-1': 102,
      'atlas:p-2': 82,
      'atlas:p-3': 82,
      'atlas:p-8': 102,
    });
    expect(await ids('nervio frénico')).toEqual([
      'atlas:p-1',
      'atlas:p-8',
      'atlas:p-2',
      'atlas:p-3',
    ]);
  });

  it('a plate counts its other terms at its best weight, up to five', async () => {
    const r = await search('nervio frenico');
    const p3 = r.plates.find((p) => p.id === 'atlas:p-3')!;
    // (the best match first: the term that begins with the query, then the one that contains it)
    expect(p3.hits.map((h) => h.text)).toEqual([
      'Nervio frénico accesorio',
      'Ramo del nervio frénico',
    ]);
  });

  it('without accents, in plural and with the last word cut', async () => {
    expect(await ids('nervios frenicos')).toEqual(await ids('nervio frénico'));
    expect(await scores('nervio fre')).toEqual({
      'atlas:p-1': 82,
      'atlas:p-2': 82,
      'atlas:p-3': 82,
      'atlas:p-8': 82,
    });
    // «dientes» is «diente» because «diente» is a word of some term.
    expect(await ids('diente')).toEqual(['atlas:p-6', 'atlas:p-5']);
    expect(await ids('dientes')).toEqual(['atlas:p-6', 'atlas:p-5']);
    // «nervi» is not a word of the atlas: it is corrected to «nervio».
    expect(await ids('nervi frenico')).toEqual(await ids('nervio frénico'));
  });

  it('the last word, half typed, also with two letters after others; one letter goes whole first, then as a start', async () => {
    expect(await ids('proceso espin')).toEqual(['atlas:p-9']);
    expect(await ids('proceso es')).toEqual(['atlas:p-9']);
    // No label has a «c» alone: «c» is then the start of «C7».
    expect(await ids('vértebra c')).toEqual(['atlas:p-6']);
    expect(await ids('vértebra c7')).toEqual(['atlas:p-6']);
  });

  it('one or two letters only as they are', async () => {
    expect(await ids('c7')).toEqual(['atlas:p-6']);
    expect((await search('C7')).plates[0]!.hits.map((h) => h.text)).toEqual(['C7']);
    expect(await ids('c')).toEqual([]);
    expect(await ids('cu')).toEqual([]);
  });

  it('synonyms both ways', async () => {
    expect(await ids('proceso mastoides')).toEqual(['atlas:p-5']);
    expect(await ids('apófisis mastoides')).toEqual(['atlas:p-5']);
    expect(await ids('ulna')).toEqual(['atlas:p-5']);
    expect(await ids('vesícula umbilical')).toEqual(['embrio:p-10']);
  });

  it('«músculo» and «hueso» may be missing from a label, but never stand for each other', async () => {
    expect(await scores('masetero')).toEqual({ 'atlas:p-6': 102, 'atlas:p-4': 102 });
    expect(await scores('músculo masetero')).toEqual({ 'atlas:p-4': 102, 'atlas:p-6': 102 });
    expect(await ids('músculo temporal')).toEqual(['atlas:p-4']);
    expect(await ids('hueso temporal')).toEqual(['atlas:p-5']);
    expect(await ids('temporal')).toEqual(['atlas:p-4', 'atlas:p-5']);
  });

  it('a query of «músculo» and «hueso» alone needs them both', async () => {
    expect(await ids('músculo hueso')).toEqual(['atlas:p-9']);
    expect(await ids('huesos músculos')).toEqual(['atlas:p-9']);
  });

  it('a title that names it puts the plate first', async () => {
    expect((await ids('nervios del cuello'))[0]).toBe('atlas:p-7');
    expect((await search('nervios del cuello')).plates[0]).toMatchObject({ score: 115, hits: [] });
  });

  it('lights up the marks of the terms found, but not of a caption; a number in a legend weighs half', async () => {
    const r = await search('nervio frénico');
    const legend = r.plates.find((p) => p.id === 'atlas:p-8')!;
    expect(legend.marks.map((m) => m.id)).toEqual([0]);
    expect(legend.hits).toEqual([{ text: 'Nervio frénico', place: 'legend', marks: [0] }]);
    const vago = (await search('nervio vago')).plates[0]!;
    expect(vago).toMatchObject({ id: 'atlas:p-8', score: 52, marks: [] });
  });

  it('filters by book and subject, and counts every book of the subject', async () => {
    const all = await search('mesonefros');
    expect(all.books).toEqual([
      { id: 'atlas', count: 0, similar: 0 },
      { id: 'embrio', count: 1, similar: 0 },
    ]);
    expect(await ids('mesonefros', { books: ['atlas'] })).toEqual([]);
    // (a book that does not exist, as one of a link written by hand, is left out: with none left, no filter)
    expect(await ids('mesonefros', { books: ['nada'] })).toEqual(['embrio:p-10']);
    expect(await ids('mesonefros', { books: ['nada', 'atlas'] })).toEqual([]);
    const anatomy = await search('nervio', { subject: 'anatomia' });
    expect(anatomy.books.map((b) => b.id)).toEqual(['atlas']);
    expect((await search('nervio', { books: ['atlas'] })).books).toContainEqual({
      id: 'embrio',
      count: 0,
      similar: 0,
    });
  });

  it('counts the similar plates of each book apart from those found', async () => {
    const r = await search('arteria frénica');
    expect(r.similar).toBeGreaterThan(0);
    const atlas = r.books.find((b) => b.id === 'atlas')!;
    expect(atlas).toEqual({ id: 'atlas', count: r.total - r.similar, similar: r.similar });
  });

  it('says what else it searched: the synonyms some plate writes, and what an acronym means', async () => {
    expect((await search('apófisis mastoides')).synonyms).toEqual({
      kind: 'synonyms',
      names: ['proceso mastoides'],
    });
    expect((await search('saco vitelino')).synonyms).toEqual({
      kind: 'synonyms',
      names: ['vesicula umbilical'],
    });
    expect((await search('aci')).synonyms).toEqual({
      kind: 'acronym',
      names: ['arteria carótida interna', 'arteria coronaria izquierda'],
    });
    // («art» is also the abbreviation of «articulación»: what was typed is not among the names)
    expect((await search('art')).synonyms).toEqual({ kind: 'acronym', names: ['arteria'] });
    expect((await search('nervio frénico')).synonyms).toBeNull();
    // (corrected, the names leave out what was searched, as they leave out what was typed)
    const corrected = await search('apofisis mastoidez');
    expect(corrected.corrected).toBe('apofisis mastoides');
    expect(corrected.synonyms).toEqual({ kind: 'synonyms', names: ['proceso mastoides'] });
    expect((await search('  ¿? ')).synonyms).toBeNull();
  });

  it('a synonym takes the accents of the labels in the words that changed, when a Spanish term writes it', async () => {
    expect((await search('ulna')).synonyms).toEqual({ kind: 'synonyms', names: ['cúbito'] });
    expect((await search('proceso mastoides')).synonyms).toEqual({
      kind: 'synonyms',
      names: ['apófisis mastoides'],
    });
    // (written only in Latin, as it is)
    expect((await search('proceso transversa')).synonyms).toEqual({
      kind: 'synonyms',
      names: ['apofisis transversa'],
    });
  });

  it('each term found says its language, for the names of a card and a mark', async () => {
    expect((await search('proceso transversa')).plates[0]!.hits).toEqual([
      { text: 'Apofisis transversa', place: 'label', marks: [0], lang: 'la' },
    ]);
  });

  it('goes by pages, and says where the next one starts', async () => {
    const first = await search('nervio', { max: 2 });
    expect(first).toMatchObject({ total: 5, next: 2 });
    const rest = await search('nervio', { after: 4, max: 2 });
    expect(rest.next).toBeNull();
    expect(rest.plates).toHaveLength(1);
  });

  it('finds nothing in an empty query', async () => {
    expect(await search('  ¿? ')).toMatchObject({ total: 0, plates: [], next: null });
  });
});

describe('a plate and the books', () => {
  it('a plate with every mark and term, and its images as keys', async () => {
    const r = await service<{ r: unknown }>('select public.plate_detail($1) as r', ['atlas:p-8']);
    const detail = PlateDetail.parse(r[0]!.r);
    expect(detail).toMatchObject({
      id: 'atlas:p-8',
      bookId: 'atlas',
      printedPage: 8,
      title: 'Lámina ocho',
    });
    expect(detail.terms[0]).toEqual({
      text: 'Nervio frénico',
      place: 'legend',
      marks: [0],
      number: '3',
    });
    expect(detail.image.media).toMatch(/^plates\/[0-9a-f]{32}\.webp$/);
    expect(
      (await service<{ r: unknown }>('select public.plate_detail($1) as r', ['atlas:p-99']))[0]!.r,
    ).toBeNull();
  });

  it('the books, in their order, with how many plates each has', async () => {
    const r = await service<{ r: { id: string; plateCount: number }[] }>(
      'select public.plate_books() as r',
    );
    expect(r[0]!.r.map((b) => [b.id, b.plateCount])).toEqual([
      ['atlas', 9],
      ['embrio', 2],
    ]);
  });
});
