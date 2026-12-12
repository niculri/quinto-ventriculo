// The figures by region and source that deck_progress() and home_counts() give as rows by priority, gathered by deck
// and by region and source, as @qv/study counts them.
import type { ByPriority, DeckProgress, HomeDeckCounts, Priority } from '@qv/schema/user';

type Key = { region: string | null; source: string | null };

function gather<T extends Key>(
  rows: readonly (readonly [string, string | null, string | null, Priority, ...number[]])[],
  make: (key: Key) => T,
  put: (into: T, at: number, figures: readonly number[]) => void,
): Map<string, T[]> {
  const out = new Map<string, Map<string, T>>();
  for (const [deckId, region, source, priority, ...figures] of rows) {
    const deck = out.get(deckId) ?? new Map<string, T>();
    const key = JSON.stringify([region, source]);
    const into = deck.get(key) ?? make({ region, source });
    put(into, priority - 1, figures);
    deck.set(key, into);
    out.set(deckId, deck);
  }
  return new Map([...out].map(([id, deck]) => [id, [...deck.values()]]));
}

const zero = (): ByPriority => [0, 0, 0];

/** deck_progress()'s `by_facet` of one deck. */
export function progressFacets(
  rows: readonly (readonly [string | null, string | null, Priority, number, number])[],
): NonNullable<DeckProgress['byFacet']> {
  const all = gather(
    rows.map((r) => ['', ...r] as const),
    (k) => ({ ...k, seen: zero(), newSuspended: zero() }),
    (into, at, [seen, newSuspended]) => {
      into.seen[at] = seen!;
      into.newSuspended[at] = newSuspended!;
    },
  );
  return all.get('') ?? [];
}

/** home_counts()'s `facets`, by deck. */
export function homeFacets(
  rows: readonly (readonly [
    string,
    string | null,
    string | null,
    Priority,
    number,
    number,
    number,
    number,
  ])[],
): Map<string, NonNullable<HomeDeckCounts['byFacet']>> {
  return gather(
    rows,
    (k) => ({ ...k, seen: zero(), hiddenNew: zero(), suspended: zero(), recall: zero() }),
    (into, at, [seen, hiddenNew, suspended, recall]) => {
      into.seen[at] = seen!;
      into.hiddenNew[at] = hiddenNew!;
      into.suspended[at] = suspended!;
      into.recall[at] = recall!;
    },
  );
}
