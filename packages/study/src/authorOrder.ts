// New cards in the author's order: once the importer placed every card, simple mode and the author's presets gather
// them by that position and keep it, as the author's Anki does with its «Prioridad» preset.
import type { CardSummary } from '@qv/schema';
import type { DeckConfig } from '@qv/srs';

/** Content imported before positions existed has none: it keeps the order of each deck's preset. */
export const cardsPlaced = (cards: readonly CardSummary[]) =>
  cards.length > 0 && cards.every((c) => typeof c.position === 'number');

/** The student's version of an author's preset keeps the author's order unless it gathers or sorts new cards otherwise:
 * changing the new cards per day or the steps must not change it. */
export const sameNewCardOrder = (a: DeckConfig, b: DeckConfig) =>
  a.newCardGatherPriority === b.newCardGatherPriority && a.newCardSortOrder === b.newCardSortOrder;

export function inAuthorOrder(
  configs: ReadonlyMap<string, DeckConfig>,
  follows: (deckId: string) => boolean,
): Map<string, DeckConfig> {
  return new Map(
    [...configs].map(([id, c]) => [
      id,
      follows(id)
        ? { ...c, newCardGatherPriority: 'lowestPosition', newCardSortOrder: 'noSort' }
        : c,
    ]),
  );
}
