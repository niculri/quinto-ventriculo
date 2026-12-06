// What `GET /api/plates/search` accepts: the text, the books and the subject to keep, and where the page starts.
import { z } from 'zod';
import { PlateBookId } from '../plates/plates';

export const PLATE_QUERY_LENGTH = 100;
/** The words a search may have (the database searches no more). */
export const PLATE_QUERY_WORDS = 12;
const MAX_BOOKS = 20;

/** The words of a search as the database counts them: letters and digits, whatever is between them. */
const plateQueryWords = (q: string) =>
  q
    .normalize('NFKC')
    .split(/[^\p{L}\p{N}_]+/u)
    .filter(Boolean).length;

export interface PlateSearch {
  q: string;
  books?: readonly string[];
  subject?: string;
  cursor?: number;
  /** Search what was typed, without correcting it. */
  literal?: boolean;
}

/**
 * An empty `books` or `subject` is no filter; a cursor is where the page starts, as the last page gave it. A text of
 * more than PLATE_QUERY_WORDS words is refused (the only way `q` fails). `literal=1` searches the text as it is, without
 * correcting it (after «Mostrando resultados de …», «Buscar en cambio …»).
 */
export const PlateSearchQuery = z.object({
  q: z
    .string()
    .optional()
    .transform((q) => (q ?? '').trim().slice(0, PLATE_QUERY_LENGTH))
    .refine((q) => plateQueryWords(q) <= PLATE_QUERY_WORDS, 'too many words'),
  books: z
    .string()
    .max(MAX_BOOKS * 41)
    .optional()
    .transform((b) => (b ? b.split(',') : []))
    .pipe(z.array(PlateBookId).max(MAX_BOOKS)),
  subject: PlateBookId.optional(),
  cursor: z
    .string()
    .regex(/^\d{1,5}$/)
    .optional()
    .transform((c) => Number(c ?? '0')),
  literal: z
    .enum(['0', '1'])
    .optional()
    .transform((l) => l === '1'),
});

export function plateSearchParams(s: PlateSearch): Record<string, string> {
  return {
    q: s.q,
    ...(s.books?.length ? { books: s.books.join(',') } : {}),
    ...(s.subject ? { subject: s.subject } : {}),
    ...(s.cursor ? { cursor: String(s.cursor) } : {}),
    ...(s.literal ? { literal: '1' } : {}),
  };
}
