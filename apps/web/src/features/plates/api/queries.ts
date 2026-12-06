// The reads of «Atlas anatomía», with their keys: the books, each page of a search (by its cursor) and a plate; and
// whether a read failed because the atlas is being updated.
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { ApiRequestError } from '../../../shared/lib/api';
import type { ApiClient } from '../../../shared/lib/api';
import { CONTENT_QUERY } from '../../../shared/lib/contentQuery';

export interface SearchKey {
  q: string;
  books: readonly string[];
  literal: boolean;
}

const plateKeys = {
  books: ['plates', 'books'] as const,
  page: (s: SearchKey, cursor: number) =>
    ['plates', 'search', s.q, [...s.books].sort().join(','), s.literal, cursor] as const,
  plate: (id: string) => ['plates', 'plate', id] as const,
};

export const plateBooksQuery = (api: ApiClient) =>
  queryOptions({
    queryKey: plateKeys.books,
    queryFn: ({ signal }) => api.plateBooks(signal),
    meta: CONTENT_QUERY,
    staleTime: 30 * 60_000,
  });

export const plateSearchQuery = (api: ApiClient, search: SearchKey, cursor: number) =>
  queryOptions({
    queryKey: plateKeys.page(search, cursor),
    queryFn: ({ signal }) =>
      api.plateSearch(
        { q: search.q, books: search.books, cursor, literal: search.literal },
        signal,
      ),
    meta: CONTENT_QUERY,
    ...(cursor === 0 ? { placeholderData: keepPreviousData } : {}),
    staleTime: 5 * 60_000,
  });

export const plateQuery = (api: ApiClient, id: string) =>
  queryOptions({
    queryKey: plateKeys.plate(id),
    queryFn: ({ signal }) => api.plate(id, signal),
    meta: CONTENT_QUERY,
    staleTime: 30 * 60_000,
  });

/** The API hides the atlas while a publication or an undo moves it, a batch at a time. */
export const atlasUpdating = (e: unknown) =>
  e instanceof ApiRequestError && e.code === 'plates_updating';
