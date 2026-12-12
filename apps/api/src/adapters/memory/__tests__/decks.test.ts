// Tests for the decks of a bundle answered in memory: the counts of a tree, the order of subdecks and cards, the kinds.
import { describe, expect, it } from 'vitest';
import type { ContentBundle } from '@qv/schema';
import { bundle } from '../../../test/draftApp';
import { memoryDecks } from '../decks';

type Deck = ContentBundle['ankiDecks'][number];
type Note = ContentBundle['ankiNotes'][number];

const deck = (id: string, name: string, over: Partial<Deck> = {}): Deck => ({
  id,
  name,
  description: '',
  parentId: null,
  semester: 2,
  courseId: 'biologia-celular',
  assessmentId: null,
  preset: null,
  position: 0,
  ...over,
});

const note = (guid: string, code: string | null, cards: [number, string][], type = '1'): Note => ({
  guid,
  noteTypeId: type,
  fields: {},
  tags: [],
  code,
  version: 1,
  createdAt: null,
  cards: cards.map(([ord, deckId]) => ({
    ord,
    deckId,
    frontHtml: `f${guid}${ord}`,
    backHtml: `b${guid}${ord}`,
    sortField: `${guid}-${ord}`,
  })),
  hash: guid,
  updatedAt: '2026-10-31T12:00:00.000Z',
  media: [],
});

const noteType = (id: string, kind: 'normal' | 'cloze', occlusion: boolean) => ({
  id,
  name: `tipo ${id}`,
  kind,
  occlusion,
  fields: ['A'],
  templates: [{ name: 't', qfmt: '', afmt: '' }],
  css: `.t${id} {}`,
  sortField: 0,
});

const base: ContentBundle = {
  ...bundle('x'),
  ankiNoteTypes: [
    noteType('1', 'normal', false),
    noteType('2', 'cloze', false),
    noteType('3', 'cloze', true),
  ],
  ankiDecks: [
    deck('root', 'A::Raiz'),
    deck('b', 'A::Raiz::B', { parentId: 'root' }),
    deck('a', 'A::Raiz::A', { parentId: 'root' }),
    deck('deep', 'A::Raiz::B::Hondo', { parentId: 'b' }),
    deck('c', 'A::Raiz::C', { parentId: 'root' }),
    deck('orphan', 'Sin ramo', { courseId: null }),
  ],
  ankiNotes: [
    note('n1', 'T-2', [[0, 'root']]),
    note('n2', null, [[0, 'a']], '2'),
    note(
      'n3',
      'T-1',
      [
        [1, 'deep'],
        [0, 'b'],
      ],
      '3',
    ),
    note(
      'n4',
      'T-1',
      [
        [0, 'a'],
        [1, 'root'],
      ],
      '9',
    ),
  ],
};

const decks = memoryDecks(base);

describe('the tree', () => {
  const byId = () => new Map(decks.tree().decks.map((d) => [d.id, d]));

  it('a deck counts the notes and cards of everything below it, a note once', () => {
    expect(byId().get('root')).toMatchObject({ noteCount: 4, cardCount: 6 });
    expect(byId().get('b')).toMatchObject({ noteCount: 1, cardCount: 2 });
    expect(byId().get('orphan')).toMatchObject({ noteCount: 0, cardCount: 0 });
  });

  it('own, exclusive and closed notes tell where a note’s cards are', () => {
    const root = byId().get('root')!;
    expect([root.ownNoteCount, root.exclusiveNoteCount, root.closedNoteCount]).toEqual([2, 1, 2]);
    const a = byId().get('a')!;
    expect([a.ownNoteCount, a.exclusiveNoteCount, a.closedNoteCount]).toEqual([2, 1, 1]);
  });

  it('counts the cards by priority and the notes by the mask of their priorities; none is 1', () => {
    const p = (n: Note, priorities: (number | null)[]): Note => ({
      ...n,
      cards: n.cards.map((c, i) => ({ ...c, priority: priorities[i] ?? null })),
    });
    const [n1, n2, n3, n4] = base.ankiNotes as [Note, Note, Note, Note];
    const tree = memoryDecks({
      ...base,
      ankiNotes: [n1, p(n2, [3]), p(n3, [2, 3]), p(n4, [1, 2])],
    }).tree();
    const of = new Map(tree.decks.map((d) => [d.id, d]));
    expect(of.get('root')).toMatchObject({
      priorityCards: [2, 2, 2],
      exclusiveNotesByMask: [1, 0, 0, 0, 0, 0, 0],
      closedNotesByMask: [1, 0, 1, 0, 0, 0, 0],
    });
    expect(of.get('a')).toMatchObject({
      priorityCards: [1, 0, 1],
      exclusiveNotesByMask: [0, 0, 0, 1, 0, 0, 0],
    });
    expect(of.get('b')).toMatchObject({ closedNotesByMask: [0, 0, 0, 0, 0, 1, 0] });
  });

  it('counts them by region and source too, only in the decks with any, as anki_deck_tree()', () => {
    const f = (n: Note, facets: [string | null, string | null][]): Note => ({
      ...n,
      cards: n.cards.map((c, i) => ({
        ...c,
        region: facets[i]?.[0] ?? null,
        source: facets[i]?.[1] ?? null,
      })),
    });
    const [n1, n2, n3, n4] = base.ankiNotes as [Note, Note, Note, Note];
    const facetted = memoryDecks({
      ...base,
      ankiNotes: [
        f(n1, [['mano', 'Libro']]),
        f(n2, [['brazo', null]]),
        f(n3, [
          ['brazo', 'Libro'],
          ['brazo', 'Libro'],
        ]),
        // Its card in A has a source; the one in the root, none.
        f(n4, [[null, 'Fotos']]),
      ],
    });
    const of = new Map(facetted.tree().decks.map((d) => [d.id, d]));
    expect(of.get('c')).not.toHaveProperty('facets');
    expect(of.get('root')?.facets).toEqual([
      {
        region: null,
        source: 'Fotos',
        cards: [1, 0, 0],
        exclusiveNotesByMask: [0, 0, 0, 0, 0, 0, 0],
        closedNotesByMask: [1, 0, 0, 0, 0, 0, 0],
      },
      {
        region: 'brazo',
        source: null,
        cards: [1, 0, 0],
        exclusiveNotesByMask: [0, 0, 0, 0, 0, 0, 0],
        closedNotesByMask: [0, 0, 0, 0, 0, 0, 0],
      },
      {
        region: 'brazo',
        source: 'Libro',
        cards: [2, 0, 0],
        exclusiveNotesByMask: [0, 0, 0, 0, 0, 0, 0],
        closedNotesByMask: [0, 0, 0, 0, 0, 0, 0],
      },
      {
        region: 'mano',
        source: 'Libro',
        cards: [1, 0, 0],
        exclusiveNotesByMask: [1, 0, 0, 0, 0, 0, 0],
        closedNotesByMask: [1, 0, 0, 0, 0, 0, 0],
      },
    ]);
    expect(of.get('b')?.facets).toEqual([
      {
        region: 'brazo',
        source: 'Libro',
        cards: [2, 0, 0],
        exclusiveNotesByMask: [0, 0, 0, 0, 0, 0, 0],
        closedNotesByMask: [1, 0, 0, 0, 0, 0, 0],
      },
    ]);
    const cards = facetted.deck('root')!.cards;
    expect(cards.find((c) => c.noteGuid === 'n2')).toMatchObject({ region: 'brazo', source: null });
    expect(cards.filter((c) => c.noteGuid === 'n4').map((c) => [c.deckId, c.source])).toEqual([
      ['a', 'Fotos'],
      ['root', undefined],
    ]);
  });

  it('a note type is listed with the names of its templates', () => {
    expect(decks.tree().noteTypes[0]).toMatchObject({ id: '1', templates: ['t'] });
  });
});

describe('a deck', () => {
  it('without a course it is as if it did not exist, and so is an unknown one', () => {
    expect(decks.deck('orphan')).toBeNull();
    expect(decks.deck('nada')).toBeNull();
    expect(decks.courseOf('orphan')).toBeNull();
    expect(decks.courseOf('nada')).toBeNull();
    expect(decks.courseOf('b')).toBe('biologia-celular');
  });

  it('its subdecks go by depth first and by name inside a depth, with their own names', () => {
    const d = decks.deck('root')!;
    expect(d.subdecks.map((s) => [s.id, s.name, s.cardCount])).toEqual([
      ['a', 'A', 2],
      ['b', 'B', 2],
      ['c', 'C', 0],
      ['deep', 'Hondo', 1],
    ]);
    expect(d).toMatchObject({ name: 'Raiz', fullName: 'A::Raiz' });
  });

  it('its cards go by code, with the ones without a code last, then by guid and ord', () => {
    const d = decks.deck('root')!;
    expect(d.cards.map((c) => `${c.noteGuid}/${c.ord}`)).toEqual([
      'n3/0',
      'n3/1',
      'n4/0',
      'n4/1',
      'n1/0',
      'n2/0',
    ]);
  });

  it('the cards with a position go first, by it, each with its priority, and the ones without as before', () => {
    const placed = (n: Note, priority: number, position: number): Note => ({
      ...n,
      cards: n.cards.map((c) => ({ ...c, priority, position: position + c.ord })),
    });
    const [n1, n2, n3, n4] = base.ankiNotes;
    const d = memoryDecks({
      ...base,
      ankiNotes: [placed(n1!, 3, 300), n2!, placed(n3!, 1, 100), n4!],
    }).deck('root')!;
    expect(d.cards.map((c) => [`${c.noteGuid}/${c.ord}`, c.priority, c.position])).toEqual([
      ['n3/0', 1, 100],
      ['n3/1', 1, 101],
      ['n1/0', 3, 300],
      ['n4/0', null, null],
      ['n4/1', null, null],
      ['n2/0', null, null],
    ]);
  });

  it('a card is a cloze, an occlusion, or a basic one when its type is a plain one or unknown', () => {
    const kinds = Object.fromEntries(decks.deck('root')!.cards.map((c) => [c.noteGuid, c.kind]));
    expect(kinds).toEqual({ n1: 'basic', n2: 'cloze', n3: 'occlusion', n4: 'basic' });
  });
});

describe('a card', () => {
  it('is found by note and order, with the css of its type or none if the type is unknown', () => {
    expect(decks.card('n2', 0)).toMatchObject({ kind: 'cloze', css: '.t2 {}', front: 'fn20' });
    expect(decks.card('n4', 1)).toMatchObject({ deckId: 'root', css: '' });
  });

  it('a note without that order is not there', () => {
    expect(decks.card('n2', 1)).toBeNull();
    expect(decks.card('nada', 0)).toBeNull();
  });
});
