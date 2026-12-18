// Tests each card's priority from its note's «Prioridad» field and its place among the new cards of the assessment.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ImportError } from '../../ImportError';
import {
  PACKAGE_ROOM,
  PRIORITY_ROOM,
  cardPriority,
  keepCardPriority,
  placeNewCards,
} from '../newCardOrder';

const spans = (priorities: number[]) =>
  priorities
    .map((p, i) => `<span class="prio-c" data-c="${String(i + 1)}">${String(p)}</span>`)
    .join('');

describe('a card’s priority', () => {
  it('keeps in the card’s html only its own number, the site’s viewer having no body for the CSS', () => {
    const tema =
      '<div class="tema">Prioridad <span class="prio-c" data-c="1">3</span><span class="prio-c" data-c="2">1</span> · TC</div>';
    expect(keepCardPriority(tema, 0)).toBe('<div class="tema">Prioridad 3 · TC</div>');
    expect(keepCardPriority(tema, 1)).toBe('<div class="tema">Prioridad 1 · TC</div>');
    expect(keepCardPriority('<p>Prioridad 2</p>', 4)).toBe('<p>Prioridad 2</p>');
  });

  it('is the field’s number when the note has one for all its cards', () => {
    expect(cardPriority('2', 0)).toBe(2);
    expect(cardPriority(' 3 ', 5)).toBe(3);
  });

  it('is its own span’s number when the cards of the note differ (data-c is the card’s ord plus one)', () => {
    const field = spans([1, 3, 2]);
    expect([0, 1, 2].map((ord) => cardPriority(field, ord))).toEqual([1, 3, 2]);
  });

  it('is unknown without the field, with an empty or another value, or without a span for that card', () => {
    expect(cardPriority(undefined, 0)).toBeNull();
    expect(cardPriority('', 0)).toBeNull();
    expect(cardPriority('alta', 0)).toBeNull();
    expect(cardPriority('4', 0)).toBeNull();
    expect(cardPriority(spans([1, 2]), 2)).toBeNull();
  });
});

const note = (guid: string, cards: [number, number | null][]) => ({
  guid,
  noteTypeId: '1',
  fields: {},
  tags: [],
  code: null,
  version: null,
  createdAt: null,
  media: [],
  cards: cards.map(([ord, priority]) => ({
    ord,
    deckId: 'd',
    frontHtml: '',
    backHtml: '',
    sortField: '',
    priority,
  })),
});

const positions = (notes: ReturnType<typeof placeNewCards>) =>
  notes.flatMap((n) => n.cards.map((c) => [`${n.guid}/${String(c.ord)}`, c.position]));

describe('a card’s place among the new cards of its assessment', () => {
  it('says its priority, then its package in the manifest, then its place in the package', () => {
    const notes = [
      note('a', [
        [0, 1],
        [1, 3],
      ]),
      note('b', [[0, 2]]),
    ];
    expect(positions(placeNewCards(notes, 2, false, 'x.apkg'))).toEqual([
      ['a/0', PRIORITY_ROOM + 2 * PACKAGE_ROOM],
      ['a/1', 3 * PRIORITY_ROOM + 2 * PACKAGE_ROOM + 1],
      ['b/0', 2 * PRIORITY_ROOM + 2 * PACKAGE_ROOM + 2],
    ]);
  });

  it('a card without a priority goes with the p1', () => {
    expect(positions(placeNewCards([note('a', [[0, null]])], 0, false, 'x.apkg'))).toEqual([
      ['a/0', PRIORITY_ROOM],
    ]);
  });

  it('a gymkana goes shuffled as the author’s script does it, by the first 32 bits of sha1(guid + ord)', () => {
    const guids = ['uno', 'dos', 'tres', 'cuatro', 'cinco'];
    const placed = placeNewCards(
      guids.map((g) => note(g, [[0, 1]])),
      0,
      true,
      'g.apkg',
    );
    const key = (g: string) =>
      parseInt(createHash('sha1').update(`${g}0`).digest('hex').slice(0, 8), 16);
    const byPosition = placed
      .map((n) => [n.guid, n.cards[0]!.position!] as const)
      .sort((a, b) => a[1] - b[1])
      .map(([g]) => g);
    expect(byPosition).toEqual([...guids].sort((a, b) => key(a) - key(b)));
    expect(byPosition).not.toEqual(guids);
  });

  it('a package with too many cards, or one past the packages an assessment has room for, stops the import', () => {
    const big = [
      note(
        'a',
        Array.from({ length: PACKAGE_ROOM + 1 }, (_, i) => [i, 1] as [number, number]),
      ),
    ];
    expect(() => placeNewCards(big, 0, false, 'x.apkg')).toThrow(ImportError);
    const last = PRIORITY_ROOM / PACKAGE_ROOM - 1;
    expect(() => placeNewCards([note('a', [[0, 1]])], last, false, 'x.apkg')).not.toThrow();
    expect(() => placeNewCards([note('a', [[0, 1]])], last + 1, false, 'x.apkg')).toThrow(
      /x\.apkg: el orden de las tarjetas nuevas admite hasta 100000 tarjetas por mazo y 1000 mazos/,
    );
  });
});
