// The decks of the tree as studying uses them: each deck's own cards, also by priority, from the subtree's counts.
import type { AnkiTreeDeck } from '@qv/schema/anki';
import { describe, expect, it } from 'vitest';
import { treeDecks } from '../treeDecks';

const tree = (
  id: string,
  name: string,
  parentId: string | null,
  cardCount: number,
  priorityCards?: [number, number, number],
): AnkiTreeDeck => ({
  id,
  name,
  parentId,
  cardCount,
  noteCount: 0,
  preset: 'Default',
  semester: null,
  courseId: null,
  assessmentId: null,
  ...(priorityCards ? { priorityCards } : {}),
});

describe('treeDecks', () => {
  it('a deck’s own cards are its count minus its subdecks’, which already hold theirs', () => {
    const out = treeDecks([
      tree('a', 'R', null, 10),
      tree('b', 'R::X', 'a', 4),
      tree('c', 'R::Y', 'a', 3),
    ]);
    expect(out.map((d) => [d.label, d.ownCards])).toEqual([
      ['R', 3],
      ['X', 4],
      ['Y', 3],
    ]);
    expect(out[1]).toMatchObject({ parentId: 'a', authorPreset: 'Default' });
    expect(out.some((d) => 'ownByPriority' in d)).toBe(false);
  });

  it('and its own by priority, when the content counts them', () => {
    const out = treeDecks([
      tree('a', 'R', null, 10, [5, 3, 2]),
      tree('b', 'R::X', 'a', 4, [1, 1, 2]),
      tree('c', 'R::Y', 'a', 3, [3, 0, 0]),
    ]);
    expect(out.map((d) => d.ownByPriority)).toEqual([
      [1, 2, 0],
      [1, 1, 2],
      [3, 0, 0],
    ]);
  });
});
