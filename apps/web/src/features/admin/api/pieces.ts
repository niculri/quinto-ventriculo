// What «Publicaciones» reads piece by piece, with its keys.
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type { PieceHistoryQuery } from '@qv/schema/http';
import type { ApiClient } from '../../../shared/lib/api';

/** Every key starts with «pieces»: publishing makes all of them old. */
export const pieceKeys = {
  all: ['pieces'] as const,
  waiting: ['pieces', 'waiting'] as const,
  history: (query: PieceHistoryQuery) => ['pieces', 'history', query] as const,
  piece: (id: string) => ['pieces', 'one', id] as const,
  changes: (id: string, version: number) => ['pieces', 'changes', id, version] as const,
  entries: (id: string, q: string) => ['pieces', 'entries', id, q] as const,
};

export const waitingQuery = (api: ApiClient) =>
  queryOptions({
    queryKey: pieceKeys.waiting,
    queryFn: async ({ signal }) => (await api.waitingPieces(signal)).pieces,
  });

export const historyQuery = (api: ApiClient, query: PieceHistoryQuery) =>
  infiniteQueryOptions({
    queryKey: pieceKeys.history(query),
    queryFn: ({ signal, pageParam }) =>
      api.pieceHistory({ ...query, ...(pageParam ? { before: pageParam } : {}) }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next,
  });

export const pieceQuery = (api: ApiClient, id: string) =>
  queryOptions({ queryKey: pieceKeys.piece(id), queryFn: ({ signal }) => api.piece(id, signal) });

export const changesQuery = (api: ApiClient, id: string, version: number) =>
  infiniteQueryOptions({
    queryKey: pieceKeys.changes(id, version),
    queryFn: ({ signal, pageParam }) => api.pieceChanges(id, version, pageParam, signal),
    initialPageParam: null as number | null,
    getNextPageParam: (page) => page.next,
  });

export const entriesQuery = (api: ApiClient, id: string, q: string) =>
  queryOptions({
    queryKey: pieceKeys.entries(id, q),
    enabled: q.length > 1,
    queryFn: async ({ signal }) => (await api.pieceEntries(id, q, signal)).entries,
  });
