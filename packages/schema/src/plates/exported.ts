// What the plates' exporter writes and the importer reads: the manifest, the vocabulary and each book's file, checked
// before anything is written (unique ids, marks that exist, boxes inside the plate, no control characters).
import { z } from 'zod';
import { PlateBookId, PlateId, PlateMark, PlatePlace } from './plates';

const MAX_TERM_WORDS = 25;

/** C0 and C1 control characters and the Unicode line breaks: a line break or a tab is never part of a label. */
const hasControl = (text: string) => {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x20 || (code >= 0x7f && code < 0xa0) || code === 0x2028 || code === 0x2029)
      return true;
  }
  return false;
};

/** A path inside the private folder it is read from: no `..` step leaves it. */
const inside = z
  .string()
  .min(1)
  .refine((path) => !path.split(/[\\/]/).includes('..'), 'a path that leaves its folder');

const clean = (max: number) =>
  z
    .string()
    .max(max)
    .refine((text) => !hasControl(text), 'control character');

export const PlatesManifest = z.object({
  id: PlateBookId,
  title: z.string().min(1),
  exportDir: inside,
  books: z
    .array(PlateBookId)
    .min(1)
    .refine((books) => new Set(books).size === books.length, 'a book is twice'),
  synonyms: inside,
});
export type PlatesManifest = z.infer<typeof PlatesManifest>;

const word = z.string().regex(/^[a-z0-9]+(?: [a-z0-9]+)*$/);

/**
 * Already normalized: lowercase, without accents nor punctuation. `acronyms` are the students' (only in queries; one
 * with two meanings searches both); `known` are words written well that the correction never takes for a misprint.
 * `functionWords`, `distinctive` and `related` are only for the similar results of a query that no term matches:
 * function words do not count, distinctive ones have to be in the term, and a word of the query may be met by a related
 * one in the rest of the plate. An abbreviation whose key ends in «_» is that letter followed by a period («a_»: «A.»
 * is «arteria», «A» alone is not); a one-letter acronym counts only as the first word of a query.
 */
export const PlateVocabulary = z.object({
  abbreviations: z.record(z.string().regex(/^(?:[a-z0-9]+(?: [a-z0-9]+)*|[a-z]+_)$/), word),
  synonyms: z.array(z.tuple([word, word])),
  acronyms: z.record(z.string().regex(/^[a-z0-9]+$/), z.array(word).min(1)).default({}),
  known: z.array(z.string().regex(/^[a-z0-9]+$/)).default([]),
  functionWords: z.array(z.string().regex(/^[a-z0-9]+$/)).default([]),
  distinctive: z.array(z.string().regex(/^[a-z0-9]+$/)).default([]),
  related: z
    .record(z.string().regex(/^[a-z0-9]+$/), z.array(z.string().regex(/^[a-z0-9]+$/)))
    .default({}),
  optional: z.array(word),
  exclusive: z.array(z.array(word).min(1)),
  dropQualifiers: z.array(z.string().regex(/^[a-z]+$/)),
});
export type PlateVocabulary = z.infer<typeof PlateVocabulary>;

export const ExportedBook = z.object({
  id: PlateBookId,
  title: clean(200).min(1),
  short: clean(60).min(1),
  edition: clean(60).nullable(),
  language: z.string().regex(/^[a-z]{2}$/),
  subject: PlateBookId,
});
export type ExportedBook = z.infer<typeof ExportedBook>;

const ExportedTerm = z.object({
  text: clean(400)
    .refine((text) => text.trim().length > 0, 'empty term')
    .refine(
      (text) => text.trim().split(/\s+/).length <= MAX_TERM_WORDS,
      'term of more than 25 words',
    ),
  marks: z.array(z.number().int().nonnegative()),
  where: PlatePlace,
  number: clean(20).optional(),
  abbr: clean(40).optional(),
  lang: z
    .string()
    .regex(/^[a-z]{2}$/)
    .optional(),
  display: clean(400).optional(),
  shared: z.boolean().optional(),
});
export type ExportedTerm = z.infer<typeof ExportedTerm>;

const ImagePath = z.string().regex(/^[a-z0-9]+\/[a-z0-9-]+(?:\.thumb)?\.webp$/);

export const ExportedPlate = z
  .object({
    id: PlateId,
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    book: PlateBookId,
    pdfPage: z.number().int().positive(),
    printedPage: z.number().int().nonnegative().nullable(),
    plateCode: clean(20).nullable(),
    title: clean(300).nullable(),
    section: clean(300).nullable(),
    image: z.object({
      full: ImagePath,
      thumb: ImagePath,
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    }),
    marks: z.array(PlateMark.extend({ text: clean(400) })),
    terms: z.array(ExportedTerm),
  })
  .superRefine((p, ctx) => {
    if (p.id !== `${p.book}:${p.slug}`)
      ctx.addIssue({ code: 'custom', message: `id is not ${p.book}:${p.slug}` });
    for (const path of [p.image.full, p.image.thumb]) {
      if (!path.startsWith(`${p.book}/`))
        ctx.addIssue({ code: 'custom', message: `${path} is not in the folder of ${p.book}` });
    }
    const ids = new Set(p.marks.map((m) => m.id));
    if (ids.size !== p.marks.length) ctx.addIssue({ code: 'custom', message: 'repeated mark id' });
    for (const t of p.terms) {
      const missing = t.marks.find((m) => !ids.has(m));
      if (missing !== undefined) {
        ctx.addIssue({
          code: 'custom',
          message: `«${t.text}» names mark ${String(missing)}, which is not there`,
        });
      }
    }
  });
export type ExportedPlate = z.infer<typeof ExportedPlate>;

export const ExportedBookFile = z
  .object({ book: ExportedBook, plates: z.array(ExportedPlate) })
  .superRefine((f, ctx) => {
    const seen = new Set<string>();
    f.plates.forEach((p, i) => {
      const path = ['plates', i];
      if (p.book !== f.book.id) {
        ctx.addIssue({ code: 'custom', path, message: `${p.id} is not of ${f.book.id}` });
      }
      if (seen.has(p.id)) ctx.addIssue({ code: 'custom', path, message: `${p.id} is twice` });
      seen.add(p.id);
    });
  });
export type ExportedBookFile = z.infer<typeof ExportedBookFile>;
