// The decks of the tree as studying uses them: each with its own cards (not its subdecks'), also by priority.

import type { AnkiTreeDeck } from '@qv/schema/anki';
import type { ByPriority } from '@qv/schema/user';

export interface TreeDeck {
  id: string;
  name: string;
  label: string;
  parentId: string | null;
  authorPreset: string | null;
  ownCards?: number;
  /** Without it (a content of before), all are of priority 1. */
  ownByPriority?: ByPriority;
}

export function treeDecks(decks: AnkiTreeDeck[]): TreeDeck[] {
  // A deck's count has its subdecks' in it.
  const below = new Map<string, number>();
  const belowBy = new Map<string, ByPriority>();
  for (const d of decks) {
    if (!d.parentId) continue;
    below.set(d.parentId, (below.get(d.parentId) ?? 0) + d.cardCount);
    belowBy.set(d.parentId, plus(belowBy.get(d.parentId), d.priorityCards));
  }
  return decks.map((d) => ({
    id: d.id,
    name: d.name,
    label: d.name.split('::').at(-1)!,
    parentId: d.parentId,
    authorPreset: d.preset,
    ownCards: d.cardCount - (below.get(d.id) ?? 0),
    ...(d.priorityCards ? { ownByPriority: minus(d.priorityCards, belowBy.get(d.id)) } : {}),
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
