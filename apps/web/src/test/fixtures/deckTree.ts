// The Anki tree of a made-up study history, as anki_deck_tree() gives it (a card without a priority is of 1).
import type { AnkiTreeDeck, CardSummary } from '@qv/schema';
import type { StudyData } from '@qv/study';

const priorityOf = (c: CardSummary) => c.priority ?? 1;

const maskOf = (cards: CardSummary[], note: string) =>
  cards.filter((c) => c.noteGuid === note).reduce((m, c) => m | (1 << (priorityOf(c) - 1)), 0);

const byMask = (cards: CardSummary[], notes: string[]) =>
  [1, 2, 3, 4, 5, 6, 7].map((m) => notes.filter((n) => maskOf(cards, n) === m).length);

export function catalogOf(data: StudyData, cards: CardSummary[]): AnkiTreeDeck[] {
  return data.decks.map((d) => {
    const mine = cards.filter((c) => c.deckId === d.id);
    const below = data.decks.filter((x) => x.name === d.name || x.name.startsWith(`${d.name}::`));
    const notes = new Set(mine.map((c) => c.noteGuid));
    const exclusive = [...notes].filter((n) =>
      cards.filter((c) => c.noteGuid === n).every((c) => c.deckId === d.id),
    );
    const closed = [...notes].filter((n) =>
      cards.filter((c) => c.noteGuid === n).every((c) => below.some((x) => x.id === c.deckId)),
    );
    const inside = cards.filter((c) => below.some((x) => x.id === c.deckId));
    const of = (p: number) => inside.filter((c) => priorityOf(c) === p).length;
    return {
      id: d.id,
      name: d.name,
      parentId: d.parentId,
      preset: d.authorPreset,
      semester: null,
      courseId: null,
      assessmentId: null,
      noteCount: 0,
      cardCount: 0,
      ownNoteCount: notes.size,
      exclusiveNoteCount: exclusive.length,
      closedNoteCount: closed.length,
      priorityCards: [of(1), of(2), of(3)],
      exclusiveNotesByMask: byMask(cards, exclusive),
      closedNotesByMask: byMask(cards, closed),
    };
  });
}
