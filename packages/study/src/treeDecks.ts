// The decks of the tree as studying uses them: each with its own cards (not its subdecks'), also by priority and, in a
// gymkana, by region and source.

import type { AnkiTreeDeck } from '@qv/schema/anki';
import type { ByPriority } from '@qv/schema/user';
import { addFacets } from './facets';
import type { FacetFigure } from './facets';

export interface TreeDeck {
  id: string;
  name: string;
  label: string;
  parentId: string | null;
  authorPreset: string | null;
  ownCards?: number;
  /** Without it (a content of before), all are of priority 1. */
  ownByPriority?: ByPriority;
  /** Only in a deck with cards of a region or a source. */
  ownFacets?: FacetFigure[];
}

const figuresOf = (d: AnkiTreeDeck) =>
  d.facets?.map((f) => ({ region: f.region, source: f.source, by: f.cards }));

/** The deck's cards of each region and source less its subdecks'; none if all are theirs. */
function ownFacets(d: AnkiTreeDeck, children: readonly AnkiTreeDeck[]) {
  const all = figuresOf(d);
  if (!all) return {};
  const own = addFacets(new Map(), all);
  for (const c of children) addFacets(own, figuresOf(c), -1);
  const left = [...own.values()].filter((f) => f.by.some((n) => n !== 0));
  return left.length ? { ownFacets: left } : {};
}

export function treeDecks(decks: AnkiTreeDeck[]): TreeDeck[] {
  // A deck's count has its subdecks' in it.
  const below = new Map<string, number>();
  const belowBy = new Map<string, ByPriority>();
  const children = new Map<string, AnkiTreeDeck[]>();
  for (const d of decks) {
    if (!d.parentId) continue;
    below.set(d.parentId, (below.get(d.parentId) ?? 0) + d.cardCount);
    belowBy.set(d.parentId, plus(belowBy.get(d.parentId), d.priorityCards));
    children.set(d.parentId, [...(children.get(d.parentId) ?? []), d]);
  }
  return decks.map((d) => ({
    id: d.id,
    name: d.name,
    label: d.name.split('::').at(-1)!,
    parentId: d.parentId,
    authorPreset: d.preset,
    ownCards: d.cardCount - (below.get(d.id) ?? 0),
    ...(d.priorityCards ? { ownByPriority: minus(d.priorityCards, belowBy.get(d.id)) } : {}),
    ...ownFacets(d, children.get(d.id) ?? []),
  }));
}

const plus = (a: ByPriority | undefined, b: ByPriority | undefined): ByPriority => [
  (a?.[0] ?? 0) + (b?.[0] ?? 0),
  (a?.[1] ?? 0) + (b?.[1] ?? 0),
  (a?.[2] ?? 0) + (b?.[2] ?? 0),
];

const minus = (a: ByPriority, b: ByPriority | undefined): ByPriority => [
  a[0] - (b?.[0] ?? 0),
  a[1] - (b?.[1] ?? 0),
  a[2] - (b?.[2] ?? 0),
];
