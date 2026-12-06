// A made-up atlas for the tests of «Atlas anatomía»: two books, a few plates with labels, numbers, a legend and a
// caption, a short vocabulary, and the importer's real CloudPlates writing them through the service role.
import type { PGlite } from '@electric-sql/pglite';
import { CloudPlates, hash } from '@qv/importer';
import type { ImportedPlate, MediaStore, PlatesBundle, ProcessedImage } from '@qv/importer';
import { serviceRpc } from './importFixtures';

type Mark = ImportedPlate['marks'][number];
type Term = ImportedPlate['terms'][number];

export function plate(
  id: string,
  title: string | null,
  parts: { marks?: Mark[]; terms: Term[] },
  version = 1,
): ImportedPlate {
  const [bookId, slug] = id.split(':') as [string, string];
  const n = Number(/\d+/.exec(slug)?.[0] ?? '1');
  const key = (k: string) => `plates/${hash(`${id}${k}${version}`).slice(0, 32)}.webp`;
  const record = {
    id,
    bookId,
    slug,
    plateCode: null,
    printedPage: n,
    pdfPage: n + 10,
    title,
    section: null,
    imageKey: key('full'),
    thumbKey: key('thumb'),
    width: 1000,
    height: 1400,
    marks: parts.marks ?? [],
    terms: parts.terms,
  };
  return { ...record, hash: hash(record) };
}

/** Plates whose every term is a label, each with its own mark. */
export function labeled(id: string, title: string | null, texts: string[]): ImportedPlate {
  const marks: Mark[] = texts.map((text, i) => ({
    id: i,
    kind: 'label',
    text,
    box: [0.05, 0.05 + i * 0.05, 0.3, 0.04],
  }));
  return plate(id, title, {
    marks,
    terms: texts.map((text, i) => ({ text, place: 'label', marks: [i] })),
  });
}

export const VOCABULARY = {
  id: 'atlas-de-prueba',
  abbreviations: { n: 'nervio', a: 'arteria', m: 'musculo', art: 'articulacion' } as Record<
    string,
    string
  >,
  synonyms: [
    ['proceso', 'apofisis'],
    ['ulna', 'cubito'],
    ['vesicula umbilical', 'saco vitelino'],
    ['proceso espinoso', 'proceso espinosa'],
  ] as [string, string][],
  optional: ['musculo', 'musculos', 'hueso', 'huesos'],
  exclusive: [
    ['musculo', 'musculos'],
    ['hueso', 'huesos'],
  ],
  qualifiers: ['cortado', 'cortada', 'reclinado'],
  acronyms: {
    art: ['arteria', 'articulacion'],
    aci: ['arteria carotida interna', 'arteria coronaria izquierda'],
    arter: ['arteria'],
  } as Record<string, string[]>,
  known: [] as string[],
  functionWords: ['de', 'del', 'la', 'las', 'los', 'el', 'y'],
  distinctive: ['arteria', 'vena', 'nervio', 'musculo', 'hueso', 'superior', 'inferior'],
  related: { dedo: ['falange', 'digital'], mano: ['palmar', 'carpo'] } as Record<string, string[]>,
};

const book = (id: string, subject: string, position: number) => {
  const record = {
    id,
    title: `Atlas ${id}`,
    shortTitle: id,
    edition: null,
    language: 'es',
    subject,
    position,
  };
  return { ...record, hash: hash(record) };
};

export function platesBundle(plates: ImportedPlate[], vocabulary = VOCABULARY): PlatesBundle {
  return {
    books: [book('atlas', 'anatomia', 0), book('embrio', 'histoembrio', 1)],
    vocabulary: { ...vocabulary, hash: hash(vocabulary) },
    plates,
  };
}

/** Every image the bundle names, a few made-up bytes each. */
export function mediaOf(bundle: PlatesBundle): Map<string, ProcessedImage> {
  const media = new Map<string, ProcessedImage>();
  for (const p of bundle.plates) {
    for (const key of [p.imageKey, p.thumbKey]) {
      media.set(key, {
        key,
        width: p.width,
        height: p.height,
        contentType: 'image/webp',
        read: async () => Buffer.from(key),
      });
    }
  }
  return media;
}

export function memoryStore() {
  const stored = new Map<string, Buffer>();
  const store: MediaStore = {
    has: async (key) => stored.has(key),
    put: async (key, body) => {
      stored.set(key, body);
    },
  };
  return { stored, store };
}

export function platesTarget(
  getDb: () => PGlite,
  schema: 'public' | 'draft',
  store: MediaStore,
  calls: { fn: string; args: Record<string, unknown> }[] = [],
) {
  return new CloudPlates({ db: serviceRpc(getDb, calls, schema), store, maxBatchItems: 2 });
}
