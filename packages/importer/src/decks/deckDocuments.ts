// The decks of a bundle as pieces: each deck that has cards is one, with its notes and the containers above it.
import { GYMKANA_DECK_LABEL } from '@qv/schema';
import type { AnkiDeckRecord, ContentBundle } from '@qv/schema';
import type { DeckDocument } from '@qv/schema/http';
import { byCode, indexEntry } from './cardIndex';

export interface DeckPiece {
  kind: 'deck' | 'gymkana';
  document: DeckDocument;
  media: string[];
}

/** Root, semester, course and assessment. */
const LEVELS_ABOVE = 4;

function withContainers(deck: AnkiDeckRecord, byId: ReadonlyMap<string, AnkiDeckRecord>) {
  const chain = [deck];
  for (let up = deck.parentId; up !== null; up = chain[0]!.parentId) chain.unshift(byId.get(up)!);
  return chain;
}

/** Those with cards by assessment and name, as the content database orders them. */
function decksWithCards(bundle: Pick<ContentBundle, 'ankiDecks' | 'ankiNotes'>) {
  const used = new Set(bundle.ankiNotes.flatMap((n) => n.cards.map((c) => c.deckId)));
  return bundle.ankiDecks
    .filter((d) => used.has(d.id))
    .sort((a, b) => Number(a.name > b.name) - Number(a.name < b.name));
}

export function deckPieces(
  bundle: Pick<ContentBundle, 'ankiDecks' | 'ankiNotes' | 'ankiNoteTypes' | 'ankiGymkanas'>,
): DeckPiece[] {
  const byId = new Map(bundle.ankiDecks.map((d) => [d.id, d]));
  const types = new Map(bundle.ankiNoteTypes.map((t) => [t.id, t]));
  // The database's order for them, whatever the package's: another order would be another version of the deck.
  const inOrder = [...bundle.ankiNotes].sort(byCode);
  const places = new Map<string, number>();
  return decksWithCards(bundle).map((deck) => {
    const place = (places.get(deck.assessmentId!) ?? 0) + 1;
    places.set(deck.assessmentId!, place);
    const levels = deck.name.split('::').slice(LEVELS_ABOVE);
    const media = new Set<string>();
    const notes = inOrder.flatMap(({ hash: _h, updatedAt: _u, media: images, ...note }) => {
      const cards = note.cards.filter((c) => c.deckId === deck.id);
      if (!cards.length) return [];
      const index = indexEntry(types.get(note.noteTypeId)!, note);
      for (const key of images) media.add(key);
      if (index.thumb) media.add(index.thumb);
      return [{ ...note, cards, index }];
    });
    return {
      kind: levels.length === 1 && levels[0] === GYMKANA_DECK_LABEL ? 'gymkana' : 'deck',
      media: [...media],
      document: {
        id: deck.id,
        title: levels.join(' · '),
        courseId: deck.courseId!,
        assessmentId: deck.assessmentId!,
        position: place,
        gymkana: bundle.ankiGymkanas?.find((g) => g.deckId === deck.id) ?? null,
        decks: withContainers(deck, byId),
        notes,
      },
    };
  });
}
