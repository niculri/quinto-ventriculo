// The search of «Atlas anatomía» as the URL keeps it: `?q=…&book=a,b&literal=1`.
import { PlateBookId } from '@qv/schema/plates';

export interface PlateQuery {
  q: string;
  books: string[];
  /** Searched as typed, without the correction. */
  literal: boolean;
}

/** A search needs two letters, as the site's search. */
export const MIN_QUERY = 2;

/**
 * A link written by hand may name a book in capitals (it goes in lower case) or something that cannot be a book (left
 * out); a book that does not exist, the search leaves out.
 */
export function readQuery(params: URLSearchParams): PlateQuery {
  const named = (params.get('book') ?? '').split(',').map((b) => b.trim().toLowerCase());
  return {
    q: params.get('q') ?? '',
    books: [...new Set(named)].filter((b) => PlateBookId.safeParse(b).success),
    literal: params.get('literal') === '1',
  };
}

export function queryParams(query: PlateQuery): Record<string, string> {
  const q = query.q.trim();
  return {
    ...(q ? { q } : {}),
    ...(query.books.length ? { book: query.books.join(',') } : {}),
    ...(q && query.literal ? { literal: '1' } : {}),
  };
}

export const toggleBook = (books: readonly string[], id: string) =>
  books.includes(id) ? books.filter((b) => b !== id) : [...books, id];
