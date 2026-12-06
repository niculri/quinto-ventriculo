// How the API reads «Atlas anatomía» (the published schema or the draft's mirror): the database gives each answer
// already in the API's shape.
import type { PlateBook } from '@qv/schema/plates';
import type { JsonBody } from './content';

interface PlateSearchParams {
  query: string;
  books: readonly string[];
  subject: string | null;
  after: number;
  limit: number;
  /** Without correcting the query. */
  literal: boolean;
}

export interface PlateRepository {
  books(): Promise<PlateBook[]>;
  /** A page of results, with each thumbnail as `{ "media": key }`. */
  searchJson(params: PlateSearchParams): Promise<JsonBody>;
  /** Null if there is no such plate. */
  plateJson(id: string): Promise<JsonBody | null>;
  /** Whether a publication or an undo is writing the atlas: meanwhile it answers as with no plates. */
  updating(): Promise<boolean>;
}

/** Without the plates the atlas is empty: no books, nothing found. */
export const NO_PLATES: PlateRepository = {
  books: () => Promise.resolve([]),
  searchJson: ({ query }) =>
    Promise.resolve(
      JSON.stringify({
        query,
        corrected: null,
        total: 0,
        similar: 0,
        books: [],
        synonyms: null,
        plates: [],
        next: null,
      }),
    ),
  plateJson: () => Promise.resolve(null),
  updating: () => Promise.resolve(false),
};
