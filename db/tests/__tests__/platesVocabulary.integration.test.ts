// The vocabulary of «Atlas anatomía» on a made-up atlas: synonyms, ambiguous names, cranial nerves' numbers,
// the students' acronyms, the correction of misspelled words (which the search says it made) and its dictionary.
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { PlateSearchResponse } from '@qv/schema/plates';
import {
  VOCABULARY,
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

// «a» alone is no longer «arteria»: «A.» with its period is (`a_`), and so «V.» (`v_`).
const vocabulary = {
  ...VOCABULARY,
  abbreviations: {
    ...Object.fromEntries(Object.entries(VOCABULARY.abbreviations).filter(([k]) => k !== 'a')),
    h: 'hueso',
    hh: 'huesos',
    a_: 'arteria',
    v_: 'vena',
    os: 'hueso',
    septima: '7',
  },
  synonyms: [
    ...VOCABULARY.synonyms,
    ['gluteo mayor', 'gluteo maximo'],
    ['gastrocnemio', 'gemelos de la pierna'],
    ['nervio facial', 'nc vii'],
    ['nervio facial', 'par vii'],
    ['nervio facial', 'vii par'],
    ['nervio facial', 'nervio 7'],
    ['ulnar', 'cubital'],
    ['fosa del codo', 'fosa ulnar'],
    ['hueso piramidal', 'triquetro'],
    ['hueso grande', 'capitado'],
    ['hematoxilina eosina', 'hueso e'],
    ['medio', 'medius'],
    ['nervio trigemino', 'nc v'],
    ['nervio trigemino', 'nervio v'],
    ['nervio trigemino', 'v par'],
    ['temporal', 'temporale'],
    ['linfatico', 'linfatica'],
    ['linfaticos', 'linfaticas'],
  ] as [string, string][],
  acronyms: { ...VOCABULARY.acronyms, a: ['arteria'], v: ['vena'] },
  known: ['tenon', 'miotoma'],
  functionWords: [...VOCABULARY.functionWords, 'a', 'e', 'o', 'u'],
};

const legends = (texts: string[]) =>
  texts.map((text) => ({ text, place: 'legend' as const, marks: [] }));
const many = (n: number, text: string) => Array.from({ length: n }, () => text);

const PLATES = [
  labeled('atlas:p-1', 'Pierna', ['Músculo gastrocnemio', 'Gemelo superior', 'Glúteo máximo']),
  labeled('atlas:p-2', 'Cabeza', ['Nervio facial (NC VII)', 'Arteria carótida interna']),
  labeled('atlas:p-3', 'Corazón', [
    'Articulación temporomandibular',
    'Arteria coronaria izquierda (ACI)',
  ]),
  labeled('atlas:p-4', 'Tórax', [
    'Arteria subclavia',
    'Arteria subclavia',
    'Arteria subclavia',
    'Ligamento arterioso',
    'Bazo',
    'Vaso linfático',
    'Hioides',
    'Cuello',
  ]),
  labeled('atlas:p-5', 'Columna', ['Nervio frénico', 'C7', 'T12', 'Ganglio geniculado']),
  labeled('atlas:p-6', 'Brazo', [
    'Músculo esquelético',
    'Glúteo mayor',
    'Articulación temporomandibular',
  ]),
  plate('atlas:p-7', null, {
    terms: legends([...many(100, 'Páncreas'), ...many(100, 'Tendón')]),
  }),
  labeled('atlas:p-8', null, ['Cabeza del práncreas', 'Cápsula de Tenon', 'Vena ácigos', 'Ácinos']),
  plate('atlas:p-9', null, {
    marks: [{ id: 0, kind: 'label', text: 'Nervio vago', box: [0.1, 0.1, 0.2, 0.05] }],
    terms: [
      { text: 'Nervio vago', place: 'label', marks: [0] },
      {
        text: 'Ramus communicans cum nervo',
        place: 'legend',
        marks: [],
        lang: 'la',
      },
    ],
  }),
  labeled('atlas:p-10', null, [
    'Músculos intercostales externos',
    'Esternón',
    'Esternón (cuerpo)',
    'Manubrio del esternón',
    'Vena yugular externa',
    'Ángulo esternal',
    'Dermatomas',
    'Miotomo',
  ]),
  labeled('atlas:p-11', null, ['Fosa del codo', 'Piramidal']),
  labeled('atlas:p-12', null, [
    'Nervio cubital',
    'Hueso piramidal',
    'Tracto piramidal',
    'Ramo frenicoabdominal',
  ]),
  labeled('atlas:p-13', null, [
    'Conducto torácico',
    'Conductos eyaculadores',
    'Aberturas de los condutos eyaculadores',
  ]),
  labeled('atlas:p-14', null, ['H. grande', 'Grandes vasos', 'Tinción H-E']),
  plate('atlas:p-15', null, {
    marks: [{ id: 0, kind: 'label', text: 'Silla turca', box: [0.1, 0.1, 0.2, 0.05] }],
    terms: [
      { text: 'Silla turca', place: 'label', marks: [0] },
      { text: 'Sella turcica', place: 'legend', marks: [], lang: 'la' },
    ],
  }),
  labeled('atlas:p-16', null, ['Glúteo medio', 'Celdillas medias']),
  labeled('atlas:p-17', 'Ligamentos de los dedos', ['Ligamento colateral', 'Ligamento palmar']),
  labeled('atlas:p-18', 'Rodilla', ['Ligamento colateral tibial', 'Menisco']),
  labeled('atlas:p-19', 'Mano', ['Nervio digital propio', 'Falange media']),
  labeled('atlas:p-20', 'Arterias coronarias', ['Arteria pulmonar izquierda']),
  labeled('atlas:p-21', null, [
    'A. tiroidea superior',
    'V. tiroidea media',
    'Rama a la glándula paratiroides',
  ]),
  labeled('atlas:p-22', null, ['A Vista lateral', '7.a costilla', 'NC V']),
  plate('atlas:p-23', null, {
    marks: [{ id: 0, kind: 'label', text: 'Escama', box: [0.1, 0.1, 0.2, 0.05] }],
    terms: [
      { text: 'Escama', place: 'label', marks: [0] },
      { text: 'Os temporale', place: 'legend', marks: [], lang: 'la' },
    ],
  }),
  labeled('atlas:p-24', null, ['Hueso temporal']),
  labeled('atlas:p-25', null, ['Músculo extensor corto de los dedos']),
  labeled('atlas:p-26', null, ['Músculo extensor de los dedos']),
  labeled('atlas:p-27', null, ['Músculo extensor de los dedos']),
  labeled('atlas:p-28', null, ['Músculo extensor de los dedos']),
  labeled('atlas:p-29', null, ['Músculo extensor de los dedos']),
  labeled('atlas:p-30', 'Dedos', ['Músculo extensor']),
  labeled('atlas:p-31', null, ['Músculo flexor corto del meñique']),
  ...[32, 33, 34, 35].map((n) => labeled(`atlas:p-${n}`, null, ['Músculo flexor del meñique'])),
  ...[36, 37, 38, 39, 40].map((n) =>
    labeled(`atlas:p-${n}`, 'Flexor corto del meñique', ['Escotadura isquiática']),
  ),
  labeled('atlas:p-41', null, ['Fibras de tipo C', 'Fibras de colágeno']),
  labeled('atlas:p-42', null, ['Fibras colágenas', 'Fibras elásticas']),
  plate('atlas:p-43', null, {
    terms: [{ text: 'Fibras de la dermis: c, detalle', place: 'caption', marks: [] }],
  }),
  labeled('atlas:p-44', null, ['Trama p. ej. reticular']),
  labeled('atlas:p-45', null, ['Nervio mediano', 'Nervio nasal', 'Trama P']),
  labeled('atlas:p-46', null, ['C']),
  labeled('atlas:p-47', null, ['trayecto de la arteria angular junto al ojo', 'A. angular']),
];

const search = async (query: string) => {
  const rows = await service<{ r: unknown }>('select public.search_plates($1) as r', [query]);
  return PlateSearchResponse.parse(rows[0]!.r);
};
const ids = async (query: string) => (await search(query)).plates.map((p) => p.id);
const hits = async (query: string) =>
  (await search(query)).plates.map((p) => [p.id, p.hits.map((h) => h.text)]);
const corrected = async (query: string) => (await search(query)).corrected;
/** The plates found as they are (not similar), with their terms. */
const found = async (query: string) =>
  (await search(query)).plates
    .filter((p) => !p.similar)
    .map((p) => [p.id, p.hits.map((h) => h.text)]);
const sql = async <T>(text: string, params: unknown[]) =>
  (await service<{ r: T }>(text, params))[0]!.r;

beforeAll(async () => {
  db = await createDatabase('content');
  // As in Supabase: without it, `plate_clip` as service_role only works once a search has cached `plate_tokens`.
  await db.exec('grant usage on schema extensions to service_role');
  const bundle = platesBundle(PLATES, vocabulary);
  await platesTarget(() => db, 'public', memoryStore().store).save(bundle, mediaOf(bundle));
});

describe('synonyms', () => {
  it('find the current name by the older one and the older one by the current', async () => {
    expect(await hits('glúteo máximo')).toEqual([
      ['atlas:p-1', ['Glúteo máximo']],
      ['atlas:p-6', ['Glúteo mayor']],
    ]);
    expect(await ids('gluteo mayor')).toEqual(['atlas:p-1', 'atlas:p-6']);
  });

  it('an ambiguous name only as a phrase: «gemelos» alone is not the gastrocnemio', async () => {
    expect(await hits('gemelos de la pierna')).toEqual([['atlas:p-1', ['Músculo gastrocnemio']]]);
    expect(await hits('gemelos')).toEqual([['atlas:p-1', ['Gemelo superior']]]);
  });

  it('the number of a cranial nerve, however it is written, is its name', async () => {
    for (const q of ['par VII', 'VII par', 'NC VII', 'nervio 7']) {
      expect(await hits(q), q).toEqual([['atlas:p-2', ['Nervio facial (NC VII)']]]);
    }
  });
});

describe('acronyms', () => {
  it('an acronym with two meanings searches both', async () => {
    expect(await hits('art carotida')).toEqual([['atlas:p-2', ['Arteria carótida interna']]]);
    expect(await hits('art temporomandibular')).toEqual([
      ['atlas:p-3', ['Articulación temporomandibular']],
      ['atlas:p-6', ['Articulación temporomandibular']],
    ]);
    expect(await hits('aci')).toEqual([
      ['atlas:p-2', ['Arteria carótida interna']],
      ['atlas:p-3', ['Arteria coronaria izquierda (ACI)']],
    ]);
  });

  it('an acronym that is also a word of a label is that whole word, never the beginning of «ácigos» or «ácinos»', async () => {
    expect(await ids('aci')).toEqual(['atlas:p-2', 'atlas:p-3']);
    expect(await ids('vena aci')).toEqual([]);
  });

  it('a cut of a word is the word, also in the middle', async () => {
    expect(await ids('arter subclavia')).toEqual(['atlas:p-4']);
  });

  it('a cut typed as the last word still begins every word it begins', async () => {
    expect(await hits('ligamento arter')).toEqual([['atlas:p-4', ['Ligamento arterioso']]]);
  });

  it('does not touch the atlases own abbreviations nor the searches of one or two letters', async () => {
    expect(await ids('c7')).toEqual(['atlas:p-5']);
    expect(await ids('t12')).toEqual(['atlas:p-5']);
    expect(await corrected('c7')).toBeNull();
  });
});

describe('the dictionary of the correction', () => {
  it('leaves Latin out: «nervo» of a Latin legend is corrected, and the legend is still found', async () => {
    expect(await corrected('nervo vago')).toBe('nervio vago');
    expect(await hits('nervo vago')).toEqual([['atlas:p-9', ['Nervio vago']]]);
    expect(await ids('communicans')).toEqual(['atlas:p-9']);
  });

  it('leaves out a misprint: a word used once next to one used a hundred times more', async () => {
    expect(await corrected('prancreas')).toBe('páncreas');
    expect(await ids('prancreas')).toEqual(['atlas:p-7']);
  });

  it('a singular or plural makes a word known only when used three times or more, or the vocabulary has it', async () => {
    expect(await corrected('arterias subclavias')).toBeNull();
    expect(await corrected('conduto torácico')).toBe('conducto torácico');
    expect(await hits('conduto torácico')).toEqual([['atlas:p-13', ['Conducto torácico']]]);
    expect(await corrected('capsula de tenones')).toBeNull();
  });

  it('keeps a rare word written well that the vocabulary knows, and a singular whose plural exists', async () => {
    expect(await corrected('capsula de tenon')).toBeNull();
    expect(await ids('capsula de tenon')).toEqual(['atlas:p-8']);
    expect(await corrected('dermatoma')).toBeNull();
    expect(await ids('dermatoma')).toEqual(['atlas:p-10']);
    expect(await corrected('miotoma')).toBeNull();
  });
});

describe('the correction of a misspelled word', () => {
  it('by how it sounds: b/v, s/c/z, a silent h, ll/y, g/j, qu/k, rr/r', async () => {
    expect(await corrected('arteria subclabia')).toBe('arteria subclavia');
    expect(await corrected('baso')).toBe('bazo');
    expect(await corrected('ioides')).toBe('hioides');
    expect(await corrected('cueyo')).toBe('cuello');
    expect(await corrected('ganglio jeniculado')).toBe('ganglio geniculado');
    expect(await corrected('eskelético')).toBe('esquelético');
    expect(await corrected('arteria carrótida')).toBe('arteria carótida');
  });

  it('else one letter away, inserted, deleted, changed or swapped, and two from eight letters on', async () => {
    expect(await corrected('nervio frenco')).toBe('nervio frénico');
    expect(await corrected('nervio fernico')).toBe('nervio frénico');
    expect(await corrected('nervio frenicoo')).toBe('nervio frénico');
    expect(await corrected('nervio frenivo')).toBe('nervio frénico');
    expect(await corrected('tempormandibulr')).toBe('temporomandibular');
    expect(await corrected('frxnxco')).toBeNull();
  });

  it('searches what it corrected, and keeps the rest as it was typed', async () => {
    const r = await search('Arteria SUBCLABIA');
    expect(r.query).toBe('Arteria SUBCLABIA');
    expect(r.corrected).toBe('Arteria subclavia');
    expect(r.plates.map((p) => p.id)).toEqual(['atlas:p-4']);
  });

  it('between candidates equally close, the one that finds plates with the rest of the query', async () => {
    expect(await corrected('esternos')).toBe('esternón');
    expect(await corrected('intercostales esternos')).toBe('intercostales externos');
    expect(await ids('intercostales esternos')).toEqual(['atlas:p-10']);
  });

  it('the last word half typed, only when the query finds nothing as it is', async () => {
    expect(await corrected('vena yugular esterna')).toBe('vena yugular externa');
    expect(await hits('vena yugular esterna')).toEqual([['atlas:p-10', ['Vena yugular externa']]]);
    expect(await corrected('angulo esterna')).toBeNull();
    expect(await corrected('nervio fr')).toBeNull();
  });

  it('what it corrected is searched as if it had been typed so', async () => {
    expect(await corrected('frenco')).toBe('frénico');
    expect(await ids('frenco')).toEqual(await ids('frénico'));
    expect((await ids('frenco')).sort()).toEqual(['atlas:p-12', 'atlas:p-5']);
  });

  it('never a word that exists, its plural, an acronym, nor the last word while it begins one', async () => {
    for (const q of [
      'arteria subclavia',
      'arterias subclavias',
      'aci',
      'art',
      'arteria subcl',
      'nervio fr',
    ]) {
      expect(await corrected(q), q).toBeNull();
    }
  });
});

describe('synonyms of a phrase and optional words a synonym brings', () => {
  it('«cubital» alone is «ulnar», and «fosa cubital» is the fossa of the elbow', async () => {
    expect(await hits('fosa cubital')).toEqual([['atlas:p-11', ['Fosa del codo']]]);
    expect(await hits('nervio cubital')).toEqual([['atlas:p-12', ['Nervio cubital']]]);
    expect(await hits('nervio ulnar')).toEqual([['atlas:p-12', ['Nervio cubital']]]);
  });

  it('a synonym some Spanish term writes stays in Spanish; one only the Latin writes takes the Latin head', async () => {
    expect((await search('nervio ulnar')).synonyms).toEqual({
      kind: 'synonyms',
      names: ['nervio cubital'],
    });
    expect((await search('hueso temporal')).synonyms).toEqual({
      kind: 'synonyms',
      names: ['os temporale'],
    });
  });

  it('«triquetro» is the bone, labeled whole or alone, never the pyramidal tract', async () => {
    expect(await hits('triquetro')).toEqual([
      ['atlas:p-11', ['Piramidal']],
      ['atlas:p-12', ['Hueso piramidal']],
    ]);
    expect((await hits('hueso piramidal')).map(([id]) => id)).toEqual(['atlas:p-11', 'atlas:p-12']);
    expect(await hits('piramidal')).toEqual([
      ['atlas:p-11', ['Piramidal']],
      ['atlas:p-12', ['Hueso piramidal', 'Tracto piramidal']],
    ]);
  });
});

describe('what was typed, when the correction finds nothing', () => {
  it('searches it as it is, uncorrected, when it finds something', async () => {
    expect(await corrected('sella turcica')).toBeNull();
    expect(await hits('sella turcica')).toEqual([['atlas:p-15', ['Sella turcica']]]);
    expect(await corrected('sila turca')).toBe('silla turca');
  });

  it('a Latin word of the vocabulary is searched in Spanish instead of corrected to another word', async () => {
    expect(await corrected('medius')).toBeNull();
    expect(await hits('medius')).toEqual([['atlas:p-16', ['Glúteo medio']]]);
  });
});

describe('what was typed, as it is («Buscar en cambio …»)', () => {
  const literal = async (query: string) => {
    const rows = await service<{ r: unknown }>(
      'select public.search_plates($1, literal => true) as r',
      [query],
    );
    return PlateSearchResponse.parse(rows[0]!.r);
  };

  it('corrects nothing, not even the last word half typed, and says so with corrected null', async () => {
    expect(await corrected('nervio frenco')).toBe('nervio frénico');
    const r = await literal('nervio frenco');
    expect([r.corrected, r.total - r.similar, r.query]).toEqual([null, 0, 'nervio frenco']);
    expect(await corrected('vena yugular esterna')).toBe('vena yugular externa');
    const half = await literal('vena yugular esterna');
    expect([half.corrected, half.total - half.similar]).toEqual([null, 0]);
  });

  it('keeps the rest: synonyms, acronyms, plurals and similar results', async () => {
    expect((await literal('glúteo máximo')).plates.map((p) => p.id)).toEqual([
      'atlas:p-1',
      'atlas:p-6',
    ]);
    expect((await literal('aci')).plates.map((p) => p.id)).toEqual(['atlas:p-2', 'atlas:p-3']);
    expect((await literal('arterias subclavias')).plates.map((p) => p.id)).toEqual(['atlas:p-4']);
    expect(await literal('ligamento colateral del dedo')).toEqual(
      await search('ligamento colateral del dedo'),
    );
  });
});

describe('similar results, when no term has every word', () => {
  it('come after the plates found, best first: a word in the title, then one missing', async () => {
    const r = await search('ligamento colateral del dedo');
    expect(r.corrected).toBeNull();
    expect([r.total, r.similar]).toEqual([2, 2]);
    expect(r.plates.map((p) => [p.id, p.similar, p.hits.map((h) => h.text)])).toEqual([
      ['atlas:p-17', true, ['Ligamento colateral']],
      ['atlas:p-18', true, ['Ligamento colateral tibial']],
    ]);
    expect(r.plates[0]!.score).toBeGreaterThan(r.plates[1]!.score);
  });

  it('what is found as it is stays as it was, and nothing similar is added to it', async () => {
    const r = await search('ligamento colateral');
    expect(r.similar).toBe(0);
    expect(r.plates.map((p) => [p.id, p.similar])).toEqual([
      ['atlas:p-17', false],
      ['atlas:p-18', false],
    ]);
  });

  it('a word may be met by a related one elsewhere in the plate, never a distinctive one nor the structure', async () => {
    expect((await search('nervio de la mano')).plates.map((p) => [p.id, p.similar])).toEqual([
      ['atlas:p-19', true],
    ]);
    expect(await hits('nervio del dedo')).toEqual([['atlas:p-19', ['Nervio digital propio']]]);
    expect(await ids('vena de la mano')).toEqual([]);
    expect(await ids('arteria colateral del dedo')).toEqual([]);
    expect(await ids('ligamento colateral inferior')).toEqual([]);
  });

  it('only for two words typed or more: an acronym is one word, though it searches three', async () => {
    expect(
      (await search('arteria coronaria izquierda')).plates.map((p) => [p.id, p.similar]),
    ).toEqual([
      ['atlas:p-3', false],
      ['atlas:p-20', true],
    ]);
    const acronym = await search('aci');
    expect([acronym.similar, acronym.plates.map((p) => p.id)]).toEqual([
      0,
      ['atlas:p-2', 'atlas:p-3'],
    ]);
  });
});

describe('similar results only when fewer than five plates match', () => {
  it('none when what matches has five plates or more, also as typed', async () => {
    const r = await search('extensor de los dedos');
    expect([r.total, r.similar]).toEqual([5, 0]);
    const literal = await service<{ r: unknown }>(
      'select public.search_plates($1, literal => true) as r',
      ['extensor de los dedos'],
    );
    expect(PlateSearchResponse.parse(literal[0]!.r).similar).toBe(0);
  });

  it('counts only the plates that match in a label, not those whose title alone names it', async () => {
    const r = await search('flexor corto del meñique');
    expect([r.total, r.similar]).toEqual([10, 4]);
    expect(r.plates.filter((p) => p.similar).map((p) => p.id)).toEqual([
      'atlas:p-32',
      'atlas:p-33',
      'atlas:p-34',
      'atlas:p-35',
    ]);
  });

  it('after the plates found when fewer match', async () => {
    const r = await search('extensor corto de los dedos');
    expect(r.plates.map((p) => [p.id, p.similar])).toEqual([
      ['atlas:p-25', false],
      ['atlas:p-26', true],
      ['atlas:p-27', true],
      ['atlas:p-28', true],
      ['atlas:p-29', true],
      ['atlas:p-30', true],
    ]);
  });
});

describe('«A.» and «V.» with their period, the ordinals, «os» and «linfática»', () => {
  it('«A.» and «V.» are artery and vein; a panel letter, an ordinal, «NC V» and the word «a» are not', async () => {
    expect(await found('arteria tiroidea superior')).toEqual([
      ['atlas:p-21', ['A. tiroidea superior']],
    ]);
    expect(await found('vena tiroidea media')).toEqual([['atlas:p-21', ['V. tiroidea media']]]);
    expect(await ids('arteria vista lateral')).toEqual([]);
    expect(await ids('arteria costilla')).toEqual([]);
    expect(await ids('rama arteria glandula')).toEqual([]);
    expect(await hits('7.a costilla')).toEqual([['atlas:p-22', ['7.a costilla']]]);
    expect(await hits('nervio trigemino')).toEqual([['atlas:p-22', ['NC V']]]);
    expect(await ids('vena')).not.toContain('atlas:p-22');
  });

  it('a student’s «a» or «v» is artery or vein only as the first word a synonym did not take, and counts to relax', async () => {
    expect(await found('a tiroidea superior')).toEqual([['atlas:p-21', ['A. tiroidea superior']]]);
    expect(await corrected('a tiroidea superior')).toBeNull();
    expect(await search('v tiroidea media')).toEqual({
      ...(await search('vena tiroidea media')),
      query: 'v tiroidea media',
    });
    expect(await hits('nervio v')).toEqual([['atlas:p-22', ['NC V']]]);
    expect(await hits('V par')).toEqual([['atlas:p-22', ['NC V']]]);
    const relaxed = await search('a glandula');
    expect(relaxed.plates.map((p) => [p.id, p.similar])).toEqual([['atlas:p-21', true]]);
    expect(await search('arteria glandula')).toMatchObject({
      total: 1,
      similar: 1,
    });
  });

  it('an ordinal is its number alone, however it is written, but not a number after a letter', async () => {
    for (const q of [
      '7 costilla',
      '7° costilla',
      '7.ª costilla',
      '7a costilla',
      '7ma costilla',
      'séptima costilla',
      'costilla 7',
    ]) {
      expect(await hits(q), q).toEqual([['atlas:p-22', ['7.a costilla']]]);
    }
    expect(await ids('c7')).toEqual(['atlas:p-5']);
    for (const [q, n] of [
      ['c12a', 'c12a'],
      ['t12.a', 't12a'],
      ['12.a costilla', '12 costilla'],
    ])
      expect(await sql<string>('select public.plate_normalize($1) as r', [q]), q).toBe(n);
  });

  it('a last word of one letter goes first whole in a label, then as the beginning of a word, and both are found', async () => {
    const r = await search('fibras c');
    expect(r.plates.map((p) => [p.id, p.similar, p.hits.map((h) => h.text)])).toEqual([
      ['atlas:p-41', false, ['Fibras de tipo C']],
      ['atlas:p-42', false, ['Fibras colágenas']],
      ['atlas:p-43', false, []],
    ]);
    expect(r.plates[1]!.score).toBeGreaterThan(r.plates[0]!.score);
    expect(r).toMatchObject({ total: 3, similar: 0 });
    expect(await found('fibras col')).toEqual([
      ['atlas:p-42', ['Fibras colágenas']],
      ['atlas:p-41', ['Fibras de colágeno']],
    ]);
  });

  it('a last letter that is a function word is only the beginning of a word', async () => {
    expect(await found('fibras e')).toEqual([['atlas:p-42', ['Fibras elásticas']]]);
  });

  it('a last letter after another word is a letter, not the abbreviation it is at the start', async () => {
    const normalize = (q: string, letter: boolean) =>
      sql<string>('select public.plate_normalize($1, true, $2) as r', [q, letter]);
    expect(await normalize('nervio m', true)).toBe('nervio m');
    expect(await normalize('nervio m', false)).toBe('nervio musculo');
    expect(await normalize('m digastrico', true)).toBe('musculo digastrico');
    expect(await normalize('nervio m.', true)).toBe('nervio musculo');
    expect(await found('nervio m')).toEqual([['atlas:p-45', ['Nervio mediano']]]);
  });

  it('a last letter as a beginning starts a word other than the ones before it', async () => {
    expect(await found('nervio n')).toEqual([['atlas:p-45', ['Nervio nasal']]]);
    expect(await found('fibras f')).toEqual([]);
  });

  it('a letter followed by a period in a label is not the letter whole, and an optional word goes on top only if it is there', async () => {
    expect(await sql<string>('select public.plate_normalize($1) as r', ['Trama p. ej.'])).toBe(
      'trama p_ ej',
    );
    expect(await hits('trama p')).toEqual([
      ['atlas:p-45', ['Trama P']],
      ['atlas:p-44', ['Trama p. ej. reticular']],
    ]);
    const muscle = await ids('musculo c');
    expect(muscle[0]).not.toBe('atlas:p-41');
    expect(muscle).toContain('atlas:p-41');
    // (not even as the term that is the query without «músculo»: the label «C» goes below)
    expect(muscle[0]).not.toBe('atlas:p-46');
    expect(muscle).toContain('atlas:p-46');
  });

  it('the terms found go from the best match to the weakest, and in the order of the plate at the same weight', async () => {
    expect(await hits('arteria angular')).toEqual([
      ['atlas:p-47', ['A. angular', 'trayecto de la arteria angular junto al ojo']],
    ]);
  });

  it('an ordinal alone or half written is also its number, and its beginning is not corrected', async () => {
    for (const q of ['séptima', 'septim', 'costilla septim']) {
      expect(await hits(q), q).toEqual([['atlas:p-22', ['7.a costilla']]]);
      expect(await corrected(q), q).toBeNull();
    }
  });

  it('«os» is the bone, and the Latin name of a bone is the Spanish one', async () => {
    expect(await ids('os temporale')).toEqual(['atlas:p-24', 'atlas:p-23']);
    expect(await ids('hueso temporal')).toEqual(['atlas:p-24', 'atlas:p-23']);
  });

  it('«linfática» is «linfático», by a pair of genders, and is not corrected', async () => {
    expect(await corrected('linfática')).toBeNull();
    expect(await hits('linfática')).toEqual([['atlas:p-4', ['Vaso linfático']]]);
  });
});

describe('«H.», the books abbreviation of «hueso»', () => {
  it('is the bone, and an «H» that is something else goes back to its meaning with a pair', async () => {
    expect(await hits('capitado')).toEqual([['atlas:p-14', ['H. grande']]]);
    expect(await corrected('h grande')).toBeNull();
    expect(await ids('hematoxilina')).toEqual(['atlas:p-14']);
  });
});

/**
 * How many calls of `fn` running `text` adds. `pg_stat_xact_user_functions` shows everything the backend has not
 * reported yet, so it may still hold the calls of an earlier transaction (it reports between transactions, at most
 * once a second): only the difference is this query's.
 */
const callsAdded = (fn: string, text: string, params: unknown[]) =>
  db.transaction(async (tx) => {
    await tx.exec("set local track_functions = 'all'");
    const count = async () =>
      (
        await tx.query<{ calls: number }>(
          'select coalesce(sum(calls), 0)::integer as calls from pg_stat_xact_user_functions where funcname = $1',
          [fn],
        )
      ).rows[0]!.calls;
    const before = await count();
    const { rows } = await tx.query<{ r: unknown }>(text, params);
    return { calls: (await count()) - before, result: rows[0]!.r };
  });

describe('the cost of a correction', () => {
  it('tries at most twelve whole queries and forty words (three of twelve words), then the most used goes', async () => {
    const query = `${'baso '.repeat(11)}zzzz`;
    const { calls, result } = await callsAdded(
      'plate_query_finds',
      'select public.search_plates($1) as r',
      [query],
    );
    expect(PlateSearchResponse.parse(result).corrected).toBe(`${'bazo '.repeat(11)}zzzz`);
    expect(calls).toBeGreaterThan(0);
    expect(calls).toBeLessThanOrEqual(3 + 2);
  });

  it('looks for the candidates of a word once, and of six different unknown words at most', async () => {
    const { calls } = await callsAdded('plate_candidates', 'select public.plate_correct($1) as r', [
      `${'baso '.repeat(11)}cuello`,
    ]);
    expect(calls).toBe(1);
    expect(await corrected('qqqa qqqb qqqc qqqd qqqe baso cuello')).toBe(
      'qqqa qqqb qqqc qqqd qqqe bazo cuello',
    );
    expect(await corrected('qqqa qqqb qqqc qqqd qqqe qqqf baso cuello')).toBeNull();
  });
});

describe('a long query', () => {
  it('searches its first twelve words only', async () => {
    const clip = (q: string) => sql<string>('select public.plate_clip($1) as r', [q]);
    expect(await clip(`${'aci '.repeat(12)}bazo`)).toBe('aci '.repeat(11) + 'aci');
    expect(await clip('  n. frénico  izquierdo ')).toBe('n. frénico izquierdo');
    expect(await clip('a.b.c.d.e.f.g.h.i.j.k.l.m')).toBe('');
    expect(await ids(`${'cuello '.repeat(12)}bazo`)).toEqual(['atlas:p-4']);
    expect((await search(`${'cuello '.repeat(11)}bazo`)).plates.map((p) => p.similar)).toEqual([
      true,
    ]);
    const r = await search(`${'aci '.repeat(12)}bazo`);
    expect(r.query).toBe('aci '.repeat(11) + 'aci');
  });
});

describe('the pieces', () => {
  it('measure the distance between two words with a swap as one step', async () => {
    const d = (a: string, b: string) =>
      sql<number>('select public.plate_edit_distance($1, $2) as r', [a, b]);
    expect(await d('frenico', 'frenico')).toBe(0);
    expect(await d('fernico', 'frenico')).toBe(1);
    expect(await d('frnico', 'frenico')).toBe(1);
    expect(await d('ab', 'ba')).toBe(1);
    expect(await d('', 'abc')).toBe(3);
    expect(await d('subclavia', 'clavicula')).toBeGreaterThan(2);
  });

  it('write how a word sounds', async () => {
    const s = (w: string) => sql<string>('select public.plate_sound($1) as r', [w]);
    expect(await s('hioides')).toBe(await s('ioides'));
    expect(await s('vaso')).toBe(await s('bazo'));
    expect(await s('geniculado')).toBe(await s('jeniculado'));
    expect(await s('guerra')).not.toBe(await s('jerra'));
    expect(await s('cuello')).toBe(await s('cueyo'));
  });
});
