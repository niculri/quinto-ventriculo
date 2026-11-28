// An assessment's gymkana: the deck «Gymkana» right under it, with cards, and the way back to its page.
import { describe, expect, it } from 'vitest';
import { GYM_CATALOG, GYM_DECK } from '../../../../test/fixtures/gymkana';
import { CATALOG } from '../../../../test/fixtures/catalog';
import { fromOf, gymkanaDeck, gymkanaOrigin } from '../gymkana';
import { buildAnkiTree } from '../tree';

describe('gymkanaDeck', () => {
  it('finds the deck named «Gymkana» right under the assessment', () => {
    const tree = buildAnkiTree(GYM_CATALOG);
    expect(gymkanaDeck(tree, 'anatomia-2/certamen-2')?.id).toBe(GYM_DECK);
    expect(gymkanaDeck(tree, 'anatomia-1/certamen-1')).toBeNull();
  });

  it('not without cards, nor deeper', () => {
    const empty = structuredClone(GYM_CATALOG);
    empty.anki.decks.find((d) => d.id === GYM_DECK)!.cardCount = 0;
    expect(gymkanaDeck(buildAnkiTree(empty), 'anatomia-2/certamen-2')).toBeNull();
    const deeper = structuredClone(CATALOG);
    deeper.anki.decks.push({
      ...deeper.anki.decks.at(-1)!,
      id: '99',
      name: `${deeper.anki.decks.at(-2)!.name}::Gymkana`,
      parentId: deeper.anki.decks.at(-2)!.id,
    });
    expect(gymkanaDeck(buildAnkiTree(deeper), 'anatomia-1/certamen-1')).toBeNull();
  });
});

describe('gymkanaOrigin', () => {
  const tree = buildAnkiTree(GYM_CATALOG);
  const from = new URLSearchParams('from=gymkana');
  const page = '/semesters/2/courses/anatomia-2/assessments/certamen-2/gymkana';

  it('from the gymkana’s page, its deck and its assessment go back there, with «Gymkana» in the crumbs', () => {
    for (const id of [GYM_DECK, '31']) {
      const origin = gymkanaOrigin(tree.byId.get(id)!, from);
      expect(origin?.to).toBe(page);
      expect(origin?.crumbs({ label: 'Tarjetas' })).toEqual([
        { label: 'Inicio', to: '/home' },
        { label: '2° Semestre', to: '/semesters/2' },
        { label: 'Anatomía II', to: '/semesters/2/courses/anatomia-2' },
        { label: 'Certamen 2', to: '/semesters/2/courses/anatomia-2#certamen-2' },
        { label: 'Gymkana', to: page },
        { label: 'Tarjetas' },
      ]);
    }
  });

  it('nothing without the query, with another value, or on a deck that is not the gymkana nor above it', () => {
    expect(gymkanaOrigin(tree.byId.get(GYM_DECK)!, new URLSearchParams())).toBeNull();
    expect(gymkanaOrigin(tree.byId.get(GYM_DECK)!, new URLSearchParams('from=x'))).toBeNull();
    expect(gymkanaOrigin(tree.byId.get('30')!, from)).toBeNull();
    const other = buildAnkiTree(CATALOG);
    const assessment = other.nodes.find((n) => n.depth === 3)!;
    expect(gymkanaOrigin(assessment, from)).toBeNull();
  });
});

describe('fromOf', () => {
  it('passes the gymkana’s query on, and nothing else', () => {
    expect(fromOf(new URLSearchParams('from=gymkana&unit=s1'))).toEqual({ from: 'gymkana' });
    expect(fromOf(new URLSearchParams('from=x'))).toEqual({});
    expect(fromOf(new URLSearchParams())).toEqual({});
  });
});
