// What the importer accepts of the plates' export: everything that breaks a plate is refused before it is written.
import { describe, expect, it } from 'vitest';
import { ExportedBookFile, PlateVocabulary, PlatesManifest } from '../exported';

const plate = (over: Record<string, unknown> = {}) => ({
  id: 'atlas:p-1',
  slug: 'p-1',
  book: 'atlas',
  pdfPage: 11,
  printedPage: 1,
  plateCode: null,
  title: 'Lámina uno',
  section: null,
  image: { full: 'atlas/p-1.webp', thumb: 'atlas/p-1.thumb.webp', width: 1000, height: 1400 },
  marks: [{ id: 0, kind: 'label', text: 'Nervio uno', box: [0.1, 0.1, 0.2, 0.05] }],
  terms: [{ text: 'Nervio uno', marks: [0], where: 'label' }],
  hash: 'ignorado',
  ...over,
});
const file = (plates: unknown[]) => ({
  book: {
    id: 'atlas',
    title: 'Atlas',
    short: 'Atlas',
    edition: null,
    language: 'es',
    subject: 'anatomia',
  },
  plates,
});
const errors = (value: unknown) => {
  const r = ExportedBookFile.safeParse(value);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('a book of the export', () => {
  it('takes a plate as the exporter writes it, without what the importer does not use', () => {
    const r = ExportedBookFile.parse(file([plate()]));
    expect(r.plates[0]).not.toHaveProperty('hash');
    expect(r.plates[0]!.terms[0]).toEqual({ text: 'Nervio uno', marks: [0], where: 'label' });
  });

  it('refuses a plate twice, one of another book or with an id that is not book:slug', () => {
    expect(errors(file([plate(), plate()]))).toContain('atlas:p-1 is twice');
    expect(errors(file([plate({ id: 'otro:p-1', book: 'otro' })]))).toContain(
      'otro:p-1 is not of atlas',
    );
    expect(errors(file([plate({ id: 'atlas:p-2' })]))).toContain('id is not atlas:p-1');
  });

  it('refuses a mark twice, a term with a mark that is not there and a box out of the plate', () => {
    const twice = plate({
      marks: [...plate().marks, { id: 0, kind: 'number', text: '1', box: [0, 0, 0.1, 0.1] }],
    });
    expect(errors(file([twice]))).toContain('repeated mark id');
    expect(
      errors(file([plate({ terms: [{ text: 'Nervio', marks: [3], where: 'label' }] })])),
    ).toContain('«Nervio» names mark 3, which is not there');
    const out = plate({ marks: [{ id: 0, kind: 'label', text: 'x', box: [0.9, 0.1, 0.2, 0.1] }] });
    expect(errors(file([out]))).toContain('the box goes out of the plate');
    const negative = plate({
      marks: [{ id: 0, kind: 'label', text: 'x', box: [-0.1, 0.1, 0.2, 0.1] }],
    });
    expect(errors(file([negative])).length).toBeGreaterThan(0);
  });

  it('refuses control characters, empty terms and terms of more than 25 words', () => {
    expect(errors(file([plate({ title: 'Lámina\u0000' })]))).toContain('control character');
    expect(
      errors(file([plate({ terms: [{ text: 'a\nb', marks: [0], where: 'label' }] })])),
    ).toContain('control character');
    expect(
      errors(file([plate({ terms: [{ text: '  ', marks: [0], where: 'label' }] })])),
    ).toContain('empty term');
    const long = Array.from({ length: 26 }, (_, i) => `p${i}`).join(' ');
    expect(
      errors(file([plate({ terms: [{ text: long, marks: [0], where: 'label' }] })])),
    ).toContain('term of more than 25 words');
    for (const separator of ['\u2028', '\u2029']) {
      expect(
        errors(file([plate({ terms: [{ text: `a${separator}b`, marks: [0], where: 'label' }] })])),
      ).toContain('control character');
    }
    const ok = Array.from({ length: 25 }, (_, i) => `p${i}`).join(' ');
    expect(errors(file([plate({ terms: [{ text: ok, marks: [0], where: 'label' }] })]))).toEqual(
      [],
    );
  });

  it('refuses an image out of the folder of its book', () => {
    const image = { full: 'otro/p-1.webp', thumb: 'atlas/p-1.thumb.webp', width: 10, height: 10 };
    expect(errors(file([plate({ image })]))).toContain(
      'otro/p-1.webp is not in the folder of atlas',
    );
    const thumb = { ...image, full: 'atlas/p-1.webp', thumb: 'otro/p-1.thumb.webp' };
    expect(errors(file([plate({ image: thumb })]))).toContain(
      'otro/p-1.thumb.webp is not in the folder of atlas',
    );
  });
});

describe('the manifest and the vocabulary', () => {
  it('take what the private content has', () => {
    expect(
      PlatesManifest.parse({
        id: 'atlas',
        title: 'Atlas',
        exportDir: 'x/y',
        books: ['atlas'],
        synonyms: 's.json',
      }),
    ).toMatchObject({ books: ['atlas'] });
    const v = {
      abbreviations: { n: 'nervio', nl: 'nodulo linfatico' },
      synonyms: [['proceso', 'apofisis']],
      optional: ['musculo'],
      exclusive: [['musculo'], ['hueso']],
      dropQualifiers: ['cortado'],
      $comment: 'se ignora',
    };
    expect(PlateVocabulary.parse(v)).not.toHaveProperty('$comment');
  });

  it('refuse a manifest that names a book twice', () => {
    const twice = PlatesManifest.safeParse({
      id: 'atlas',
      title: 'Atlas',
      exportDir: 'x/y',
      books: ['atlas', 'atlas'],
      synonyms: 's.json',
    });
    expect(twice.error?.issues.map((i) => i.message)).toEqual(['a book is twice']);
  });

  it('refuse a manifest whose export or vocabulary leaves its folder', () => {
    const manifest = (exportDir: string, synonyms: string) =>
      PlatesManifest.safeParse({
        id: 'atlas',
        title: 'Atlas',
        exportDir,
        books: ['atlas'],
        synonyms,
      }).error?.issues.map((i) => i.message) ?? [];
    expect(manifest('../afuera', 's.json')).toEqual(['a path that leaves its folder']);
    expect(manifest('x/../../afuera', 's.json')).toEqual(['a path that leaves its folder']);
    expect(manifest('x/y', '../s.json')).toEqual(['a path that leaves its folder']);
    expect(manifest('x\\..\\y', 's.json')).toEqual(['a path that leaves its folder']);
    expect(manifest('x/y..z', 's..json')).toEqual([]);
  });

  it('refuse a vocabulary that is not normalized', () => {
    const v = {
      abbreviations: {},
      synonyms: [['Apófisis', 'proceso']],
      optional: [],
      exclusive: [],
      dropQualifiers: [],
    };
    expect(PlateVocabulary.safeParse(v).success).toBe(false);
  });

  it('take the acronyms, normalized and with at least one meaning; without them, none', () => {
    const v = { abbreviations: {}, synonyms: [], optional: [], exclusive: [], dropQualifiers: [] };
    expect(PlateVocabulary.parse(v).acronyms).toEqual({});
    const acronyms = { art: ['arteria', 'articulacion'], aci: ['arteria carotida interna'] };
    expect(PlateVocabulary.parse({ ...v, acronyms }).acronyms).toEqual(acronyms);
    expect(PlateVocabulary.safeParse({ ...v, acronyms: { ACI: ['arteria'] } }).success).toBe(false);
    expect(PlateVocabulary.safeParse({ ...v, acronyms: { aci: [] } }).success).toBe(false);
    expect(PlateVocabulary.safeParse({ ...v, acronyms: { aci: ['Arteria'] } }).success).toBe(false);
  });

  it('take the known words, one normalized word each; without them, none', () => {
    const v = { abbreviations: {}, synonyms: [], optional: [], exclusive: [], dropQualifiers: [] };
    expect(PlateVocabulary.parse(v).known).toEqual([]);
    expect(PlateVocabulary.parse({ ...v, known: ['tenon', 'urinario'] }).known).toEqual([
      'tenon',
      'urinario',
    ]);
    expect(PlateVocabulary.safeParse({ ...v, known: ['Tenon'] }).success).toBe(false);
    expect(PlateVocabulary.safeParse({ ...v, known: ['dos palabras'] }).success).toBe(false);
  });
});
