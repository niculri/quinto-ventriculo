// A search of «Atlas anatomía»: its first page and the ones «Mostrar más» added, and, when it was searched as typed, the
// correction it would have had (for «¿Quisiste decir …?»).
import { useQueries, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useApi } from '../../../shared/hooks/useApi';
import { plateSearchQuery } from '../api/queries';
import { MIN_QUERY } from '../model/searchState';
import type { PlateQuery } from '../model/searchState';

export function usePlateSearch(query: PlateQuery) {
  const api = useApi();
  const key = { q: query.q.trim(), books: query.books, literal: query.literal };
  const active = key.q.length >= MIN_QUERY;
  const id = JSON.stringify(key);
  const [more, setMore] = useState<{ id: string; cursors: number[] }>({ id, cursors: [] });
  const cursors = more.id === id ? more.cursors : [];
  // The first page keeps the last results on screen while the next arrive; useQueries would not.
  const first = useQuery({ ...plateSearchQuery(api, key, 0), enabled: active });
  const rest = useQueries({
    queries: cursors.map((cursor) => ({ ...plateSearchQuery(api, key, cursor), enabled: active })),
  });
  const typed = useQuery({
    ...plateSearchQuery(api, { ...key, literal: false }, 0),
    enabled: active && key.literal,
  });
  const last = rest.at(-1) ?? first;
  const next = last.data?.next ?? null;
  return {
    active,
    first,
    plates: [first, ...rest].flatMap((p) => p.data?.plates ?? []),
    next: active ? next : null,
    loadingMore: rest.length > 0 && last.isPending,
    loadMore: () => {
      if (next !== null) setMore({ id, cursors: [...cursors, next] });
    },
    /** What the typed text would have been corrected to, while it is searched as typed. */
    suggestion: key.literal ? (typed.data?.corrected ?? null) : null,
  };
}

export type PlateSearchState = ReturnType<typeof usePlateSearch>;
