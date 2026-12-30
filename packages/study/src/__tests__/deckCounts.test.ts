// Tests the deck list's counts over a tree like the published one, with the study queue's limits through it.

import { describe, expect, it, vi } from 'vitest';
import type { CardSummary, DeckDetail } from '@qv/schema/anki';
import { deckCounts, nextCountChange } from '../deckCounts';
import { CARDS, NOON, makeData, reviewRow, rowFor } from './studyData';
import { defaultPreferences } from '../preferences';
import type { StoredCard } from '@qv/schema/user';
import { blankRow } from '../session';
import { countsOf } from '@qv/srs';
import { buildQueue, cardKey, queueCards } from '../scheduler';
import type { StudyData, TreeDeck } from '../scheduler';
import { EMPTY_PLAN } from '../simple';

function tree(): StudyData {
  const decks: TreeDeck[] = [];
  const add = (id: string, name: string, parentId: string | null, preset = 'Default') =>
    decks.push({ id, name, label: name.split('::').at(-1)!, parentId, authorPreset: preset });
  add('1', 'R', null);
  add('2', 'R::S1', '1');
  add('3', 'R::S1::C', '2');
  add('4', 'R::S1::C::A', '3');
  for (const w of [1, 2]) {
    add(`5${w}`, `R::S1::C::A::W${w}`, '4');
    for (const d of [1, 2]) {
      add(`6${w}${d}`, `R::S1::C::A::W${w}::D${d}`, `5${w}`);
      add(`7${w}${d}`, `R::S1::C::A::W${w}::D${d}::Extras`, `6${w}${d}`, 'Extras');
    }
  }
  add('8', 'R::S2', '1');
  const leaves = decks.filter((d) => d.name.split('::').length >= 6).map((d) => d.id);
  const cards: CardSummary[] = [];
  for (let i = 0; i < 120; i++) {
    const deckId = leaves[i % leaves.length]!;
    const card = (ord: number, deck: string) =>
      cards.push({
        noteGuid: `n${String(i).padStart(3, '0')}`,
        ord,
        deckId: deck,
        code: null,
        version: null,
        kind: 'basic',
        text: '',
      });
    card(0, deckId);
    if (i % 5 === 0 && !deckId.startsWith('7')) card(1, `7${deckId.slice(1)}`);
  }
  const now = Date.parse('2026-10-31T15:00:00Z');
  const rows = new Map<string, StoredCard>();
  cards.forEach((c, i) => {
    if (i % 3 !== 0) return;
    const day = 86_400_000;
    rows.set(cardKey(c), {
      ...blankRow(c),
      phase: 'review',
      interday: true,
      due: new Date(now - (i % 4) * day - 12 * 3600_000).toISOString(),
      interval: 4,
      stability: 4,
      difficulty: 5,
      reps: 3,
      lastReview: new Date(now - 5 * day).toISOString(),
      suspended: i % 21 === 0,
    });
  });
  const deck: DeckDetail = {
    id: '1',
    name: 'R',
    fullName: 'R',
    description: '',
    courseId: null,
    assessmentId: null,
    preset: 'Default',
    noteCount: 120,
    cardCount: cards.length,
    subdecks: decks.slice(1).map((d) => ({
      id: d.id,
      name: d.label,
      parentId: d.parentId,
      preset: d.authorPreset,
      cardCount: 0,
    })),
    cards,
    presets: [],
  };
  return {
    deck,
    decks,
    authorPresets: [
      { name: 'Default', config: { new: { perDay: 7 }, rev: { perDay: 200 } } },
      { name: 'Extras', config: { new: { perDay: 0 }, rev: { perDay: 4 } } },
    ],
    rows,
    answers: [{ deckId: '611', queueBefore: 'new' }],
    prefs: { ...defaultPreferences('America/Santiago'), fullAnki: true },
    presets: [],
    settings: [],
    plan: {
      ...EMPTY_PLAN,
      activations: decks
        .filter((d) => d.name.split('::').length === 5)
        .map((d) => ({ deckId: d.id, active: true })),
    },
  };
}

describe('the counts of the deck list', () => {
  it('each deck counts as the queue built from it with every card ', () => {
    const data = tree();
    const now = Date.parse('2026-10-31T15:00:00Z');
    const counts = deckCounts(data, now);
    expect(counts.size).toBe(data.decks.length);
    const all = queueCards(data, now);
    for (const d of data.decks) {
      const expected = countsOf(buildQueue(data, d.id, now, undefined, undefined, all));
      expect([d.name, counts.get(d.id)]).toEqual([d.name, expected]);
    }
    expect(counts.get('1')!.new).toBe(19);
    expect(counts.get('1')!.review).toBeGreaterThan(10);
    expect(counts.get('711')!.review).toBeLessThanOrEqual(4);
    expect(counts.get('611')!.new).toBeGreaterThan(0);
    expect(counts.get('711')!.new).toBeGreaterThan(0);
    expect(counts.get('8')).toEqual({ new: 0, learning: 0, review: 0 });
  });
});

const [n1o0, n1o1, n2o0, n3o0] = CARDS as [
  (typeof CARDS)[0],
  (typeof CARDS)[0],
  (typeof CARDS)[0],
  (typeof CARDS)[0],
];

describe('when the counts change by themselves', () => {
  const learningAt = (c: (typeof CARDS)[number], minutes: number, over = {}) =>
    rowFor(c, {
      phase: 'learning',
      due: new Date(NOON + minutes * 60_000).toISOString(),
      lastReview: new Date(NOON).toISOString(),
      ...over,
    });
  const data = (rows: ReturnType<typeof rowFor>[]) => makeData({ rows });
  // The sample preferences look 20 minutes ahead.

  it('is the moment the first learning step enters the learn-ahead limit', () => {
    const rows = [learningAt(n1o0, 90), learningAt(n1o1, 50), learningAt(n2o0, 70)];
    expect(nextCountChange(data(rows), NOON)).toBe(NOON + 30 * 60_000);
  });

  it('ignores steps that are already inside the window or exactly at its edge', () => {
    const rows = [learningAt(n1o0, 10), learningAt(n1o1, 20), learningAt(n2o0, 45)];
    expect(nextCountChange(data(rows), NOON)).toBe(NOON + 25 * 60_000);
  });

  it('a burial that ends counts too, whichever comes first', () => {
    const buried = reviewRow(n3o0, { buriedUntil: new Date(NOON + 10 * 60_000).toISOString() });
    expect(nextCountChange(data([buried, learningAt(n1o0, 90)]), NOON)).toBe(NOON + 10 * 60_000);
  });

  it('ignores new cards, cards due a whole day later and cards without a date', () => {
    const forgotten = rowFor(n1o0, { due: new Date(NOON + 90 * 60_000).toISOString() });
    const nodate = rowFor(n1o1, { phase: 'learning', due: null });
    const review = reviewRow(n2o0, { dueInDays: 3 });
    expect(nextCountChange(data([forgotten, nodate, review]), NOON)).toBeNull();
  });

  it('a longer learn-ahead limit brings the change forward', () => {
    const rows = [learningAt(n1o0, 90)];
    const longer = makeData({
      rows,
      over: { prefs: { ...defaultPreferences('America/Santiago'), learnAheadMinutes: 60 } },
    });
    expect(nextCountChange(longer, NOON)).toBe(NOON + 30 * 60_000);
  });

  it('without a given time it uses the clock', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOON);
    try {
      expect(nextCountChange(data([learningAt(n1o0, 90)]))).toBe(NOON + 70 * 60_000);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a deck the tree does not know', () => {
  it('gets no counts, while the rest of the tree does', () => {
    const data = makeData({ rows: [reviewRow(n1o0, { dueInDays: 0 })] });
    const withGhost = {
      ...data,
      deck: {
        ...data.deck,
        subdecks: [
          ...data.deck.subdecks,
          { id: 'ghost', name: 'G', parentId: null, preset: null, cardCount: 0 },
        ],
      },
    };
    const counts = deckCounts(withGhost, NOON);
    expect(counts.has('ghost')).toBe(false);
    expect(counts.get('5')?.review).toBe(1);
  });
});
