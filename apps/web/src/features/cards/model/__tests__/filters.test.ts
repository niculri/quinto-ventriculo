// Tests the cards page's filters: each option counted with the others as they are, the groups they leave and how
// their work grows with a large assessment.

import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '../../../../test/fixtures/cards';
import { CATALOG } from '../../../../test/fixtures/catalog';
import { buildAnkiTree } from '../../../catalog/model/tree';
import { lectureOf } from '../../../catalog/model/scope';
import { cardKey } from '@qv/study';
import { syntheticIndex, syntheticRows } from '../../api/demo';
import { explorerNotes } from '../explorer';
import { NO_FILTERS, applyFilters } from '../filters';
import { groupNotes } from '../groups';
import { listItems, listMetrics } from '../list';
import { practiceCards } from '../practice';
import { storedCard } from '../../../../test/fixtures/storedCard';

describe('the cards page’s model', () => {
  it('counts each option with the others as they are, and groups the images of a lecture together', () => {
    const tree = buildAnkiTree(CATALOG);
    const rows = new Map(
      [
        storedCard('s@/AqX%n?#', 0, '20'),
        storedCard('cloze-1', 0, '20', { lapses: 2 }),
        storedCard('cloze-1', 1, '21', { suspended: true }),
      ].map((r) => [cardKey(r), r]),
    );
    const notes = explorerNotes([CARD_INDEX], (id) => lectureOf(tree.byId.get(id))?.id ?? id, rows);
    expect(new Set(notes.map((n) => n.lectureId))).toEqual(new Set(['20']));
    const all = applyFilters(notes, NO_FILTERS);
    expect(all.matched).toHaveLength(3);
    expect(all.facets.state).toEqual({
      all: 3,
      new: 1,
      seen: 2,
      hard: 1,
      failed: 0,
      marked: 0,
      hidden: 1,
    });
    expect(all.facets.origin).toEqual({ profe: 1, control: 0, clinica: 0, complemento: 0 });
    expect(all.facets.kind).toEqual({ all: 3, text: 2, image: 1 });
    const hard = applyFilters(notes, { ...NO_FILTERS, state: 'hard' });
    expect(hard.matched.map((m) => m.cards.map((c) => c.ord))).toEqual([[0]]);
    expect(hard.facets.kind).toEqual({ all: 1, text: 1, image: 0 });
    const lectures = groupNotes(all.matched);
    expect(lectures.map((l) => l.groups.map((g) => [g.title, g.items.length]))).toEqual([
      [
        ['Columna cervical', 2],
        ['Imágenes', 1],
      ],
    ]);
    expect(practiceCards(lectures, 'all')).toHaveLength(3);
    expect(
      practiceCards(
        groupNotes(applyFilters(notes, { ...NO_FILTERS, state: 'hidden' }).matched),
        'hidden',
      ),
    ).toHaveLength(1);
  });

  describe('with the same notes', () => {
    const tree = buildAnkiTree(CATALOG);
    const rows = new Map(
      [
        storedCard('s@/AqX%n?#', 0, '20'),
        storedCard('cloze-1', 0, '20', { lapses: 2 }),
        storedCard('cloze-1', 1, '21', { suspended: true }),
      ].map((r) => [cardKey(r), r]),
    );
    const notes = explorerNotes([CARD_INDEX], (id) => lectureOf(tree.byId.get(id))?.id ?? id, rows);
    const ords = (f: Partial<typeof NO_FILTERS>) =>
      applyFilters(notes, { ...NO_FILTERS, ...f }).matched.map((m) => m.cards.map((c) => c.ord));

    it('«failed» leaves out a hidden card, even one that failed', () => {
      const failed = new Set([
        cardKey({ noteGuid: 'cloze-1', ord: 0 }),
        cardKey({ noteGuid: 'cloze-1', ord: 1 }),
      ]);
      expect(ords({ state: 'failed', failed })).toEqual([[0]]);
    });

    it('several origins leave the notes that have any of them, not only those that have all', () => {
      expect(ords({ origins: ['profe', 'control'] })).toEqual(ords({ origins: ['profe'] }));
      expect(ords({ origins: ['profe'] })).not.toEqual([]);
      expect(ords({ origins: ['control'] })).toEqual([]);
    });
  });

  it('filtering, grouping and listing read the notes in proportion to how many there are', () => {
    let reads = 0;
    const counted = <T extends object>(target: T): T =>
      new Proxy(target, {
        get: (t, key) => {
          reads++;
          return Reflect.get(t, key) as unknown;
        },
      });
    const tree = buildAnkiTree(CATALOG);
    const work = (size: number) => {
      const index = syntheticIndex('anatomia-1/certamen-1', CATALOG.anki.decks, size);
      const rows = new Map(syntheticRows(index, Date.now()).map((r) => [cardKey(r), r]));
      const notes = explorerNotes(
        [index],
        (id) => lectureOf(tree.byId.get(id))?.id ?? id,
        rows,
      ).map(counted);
      reads = 0;
      for (const state of ['all', 'hard', 'new', 'seen', 'marked'] as const) {
        const { matched } = applyFilters(notes, { ...NO_FILTERS, state, origins: ['profe'] });
        const lectures = groupNotes(matched);
        for (const l of lectures) for (const g of l.groups) g.items = counted(g.items);
        listItems(lectures, listMetrics(800, true));
      }
      return reads;
    };
    const small = work(1000);
    expect(small).toBeGreaterThan(1000);
    expect(work(2000)).toBeLessThanOrEqual(2.2 * small);
  });
});
