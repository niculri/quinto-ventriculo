// The browser copy's figures by region and source, tallied as deck_progress() and home_counts() give them: rows by deck,
// region, source and priority of the cards that have a region or a source.
import type { DeckProgress, HomeDeckCounts, Priority, StoredCard } from '@qv/schema/user';
import { homeFacets, progressFacets } from './facetFigures';

const faceted = (c: StoredCard) => !c.retiredAt && (!!c.region || !!c.source);

function tally(cards: readonly StoredCard[], size: number, figures: (c: StoredCard) => number[]) {
  const rows = new Map<string, [string, string | null, string | null, Priority, ...number[]]>();
  for (const c of cards.filter(faceted)) {
    const priority = c.priority ?? 1;
    const key = JSON.stringify([c.deckId, c.region ?? null, c.source ?? null, priority]);
    const row = rows.get(key) ?? [
      c.deckId,
      c.region ?? null,
      c.source ?? null,
      priority,
      ...Array<number>(size).fill(0),
    ];
    figures(c).forEach((n, i) => (row[4 + i] = (row[4 + i] as number) + n));
    rows.set(key, row);
  }
  // In the database's order: by deck, region and source (none first: they are never empty), priority.
  const keyOf = (r: typeof rows extends Map<string, infer R> ? R : never) =>
    [r[0], r[1] ?? '', r[2] ?? ''] as const;
  const order = (a: string, b: string) => Number(a > b) - Number(a < b);
  return [...rows.values()].sort((a, b) => {
    const [x, y] = [keyOf(a), keyOf(b)];
    return order(x[0], y[0]) || order(x[1], y[1]) || order(x[2], y[2]) || a[3] - b[3];
  });
}

/** deck_progress()'s `byFacet`, by deck. */
export function localProgressFacets(
  cards: readonly StoredCard[],
): Map<string, NonNullable<DeckProgress['byFacet']>> {
  const rows = tally(cards, 2, (c) => (c.phase === 'new' ? [0, Number(c.suspended)] : [1, 0])) as [
    string,
    string | null,
    string | null,
    Priority,
    number,
    number,
  ][];
  const decks = new Map<string, (typeof rows)[number][]>();
  for (const r of rows) decks.set(r[0], [...(decks.get(r[0]) ?? []), r]);
  return new Map(
    [...decks].map(([id, list]) => [id, progressFacets(list.map(([, ...rest]) => rest))]),
  );
}

/** home_counts()'s `facets`, by deck, with each card's figures as the deck's are counted. */
export function localHomeFacets(
  cards: readonly StoredCard[],
  figures: (c: StoredCard) => {
    seen: number;
    hiddenNew: number;
    suspended: number;
    recall: number;
  },
): Map<string, NonNullable<HomeDeckCounts['byFacet']>> {
  const rows = tally(cards, 4, (c) => {
    const f = figures(c);
    return [f.seen, f.hiddenNew, f.suspended, f.recall];
  }) as [string, string | null, string | null, Priority, number, number, number, number][];
  return homeFacets(rows);
}
