// The «Atlas anatomía» plates as the API gives them: the books, a plate with its marks and terms, and a page of a search.
import { z } from 'zod';

export const PLATE_PAGE_SIZE = 24;

export const PlateBookId = z
  .string()
  .max(40)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const PlateId = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+:[a-z0-9]+(?:-[a-z0-9]+)*$/);

const share = z.number().min(0).max(1);

/** Where a mark is on the plate, as shares of its width and height: x, y, width, height. */
export const PlateBox = z
  .tuple([share, share, share, share])
  .refine(([x, y, w, h]) => x + w <= 1 && y + h <= 1, 'the box goes out of the plate');

export const PlateMarkKind = z.enum(['label', 'number', 'abbr', 'legend', 'caption', 'title']);

/** `drawn: false`: a label the book's file does not draw, whose name the viewer has to write. */
export const PlateMark = z.object({
  id: z.number().int().nonnegative(),
  kind: PlateMarkKind,
  text: z.string(),
  box: PlateBox,
  drawn: z.literal(false).optional(),
});
export type PlateMark = z.infer<typeof PlateMark>;

export const PlatePlace = z.enum(['label', 'legend', 'abbr', 'caption', 'title']);

/** A signed image of the store: the Worker adds `src` to the `media` key the database gives. */
const PlateMedia = z.object({ media: z.string(), src: z.string().optional() });

export const PlateTerm = z.object({
  text: z.string(),
  place: PlatePlace,
  marks: z.array(z.number().int().nonnegative()),
  number: z.string().optional(),
  abbr: z.string().optional(),
  lang: z.string().optional(),
  display: z.string().optional(),
});
export type PlateTerm = z.infer<typeof PlateTerm>;

export const PlateBook = z.object({
  id: PlateBookId,
  title: z.string(),
  shortTitle: z.string(),
  edition: z.string().nullable(),
  language: z.string(),
  subject: z.string(),
  plateCount: z.number().int().nonnegative(),
});
export type PlateBook = z.infer<typeof PlateBook>;

export const PlateBooks = z.object({ books: z.array(PlateBook) });
export type PlateBooks = z.infer<typeof PlateBooks>;

export const PlateDetail = z.object({
  id: PlateId,
  bookId: PlateBookId,
  bookTitle: z.string(),
  bookShortTitle: z.string(),
  edition: z.string().nullable(),
  plateCode: z.string().nullable(),
  printedPage: z.number().int().nullable(),
  title: z.string().nullable(),
  section: z.string().nullable(),
  image: PlateMedia.extend({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  thumb: PlateMedia,
  marks: z.array(PlateMark),
  terms: z.array(PlateTerm),
});
export type PlateDetail = z.infer<typeof PlateDetail>;

/** A term that a search found, with the marks it lights up. */
export const PlateHit = PlateTerm.pick({ text: true, place: true, marks: true, lang: true });
export type PlateHit = z.infer<typeof PlateHit>;

export const PlateResult = z.object({
  id: PlateId,
  bookId: PlateBookId,
  plateCode: z.string().nullable(),
  printedPage: z.number().int().nullable(),
  title: z.string().nullable(),
  score: z.number(),
  /** Found by relaxing the query (no term has every word): it comes after every plate that is not. */
  similar: z.boolean(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  thumb: PlateMedia,
  /** The marks to light up: those of the terms found, but not of a caption. */
  marks: z.array(PlateMark),
  hits: z.array(PlateHit),
});
export type PlateResult = z.infer<typeof PlateResult>;

/**
 * What else a search goes by: what each meaning of an acronym is (`acronym`), or the query's synonyms that some atlas
 * writes (`synonyms`), as the labels write them.
 */
export const PlateSynonyms = z.object({
  kind: z.enum(['acronym', 'synonyms']),
  names: z.array(z.string()),
});
export type PlateSynonyms = z.infer<typeof PlateSynonyms>;

/**
 * `corrected`: what was searched when a word of the query is not in the atlases and was corrected («arteria
 * subclavia» for «arteria subclabia»), else null; `books`: every book of the subject with how many plates it finds
 * there and how many similar ones, for the filters; `similar`: how many of `total` are similar results (they come last,
 * for «Resultados parecidos»); `synonyms`: what else it searched, or null; `next`: the next cursor.
 */
export const PlateSearchResponse = z.object({
  query: z.string(),
  corrected: z.string().nullable(),
  total: z.number().int().nonnegative(),
  similar: z.number().int().nonnegative(),
  books: z.array(
    z.object({
      id: PlateBookId,
      count: z.number().int().nonnegative(),
      similar: z.number().int().nonnegative(),
    }),
  ),
  synonyms: PlateSynonyms.nullable(),
  plates: z.array(PlateResult),
  next: z.number().int().positive().nullable(),
});
export type PlateSearchResponse = z.infer<typeof PlateSearchResponse>;
