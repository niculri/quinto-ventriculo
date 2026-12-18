// Each card's priority (its note's «Prioridad» field) and where it comes out among its assessment's new cards, as in
// the author's Anki: every p1, then p2, then p3; inside, the packages in the manifest's order and each in its own.
import { createHash } from 'node:crypto';
import type { ImportedAnkiNote } from '@qv/schema';
import { ImportError } from '../ImportError';

type Note = Omit<ImportedAnkiNote, 'hash' | 'updatedAt'>;

const WHOLE = /^\s*([123])\s*$/;
// A note whose cards differ has one span per card; the template shows the one of the active card (data-c = ord + 1).
const PER_CARD = /<span class="prio-c" data-c="(\d+)">\s*([123])\s*<\/span>/g;

export function cardPriority(field: string | undefined, ord: number): number | null {
  if (field === undefined) return null;
  const whole = WHOLE.exec(field);
  if (whole) return Number(whole[1]);
  for (const m of field.matchAll(PER_CARD)) if (Number(m[1]) === ord + 1) return Number(m[2]);
  return null;
}

/** The card's own number where the note has one per card: the template's CSS picks it with `body:has(…)`, and the
 * site's viewer has no body (a shadow root), so it would show none. */
export function keepCardPriority(html: string, ord: number): string {
  return html.replace(PER_CARD, (_, c: string, p: string) => (Number(c) === ord + 1 ? p : ''));
}

/** Room for each package and each priority: a position says priority, package and place in the package at once. */
export const PACKAGE_ROOM = 100_000;
export const PRIORITY_ROOM = 100_000_000;

/** The author's script shuffles a gymkana by the first 32 bits of sha1(guid + ord): its stations of a part apart. */
const shuffleKey = (guid: string, ord: number) =>
  parseInt(
    createHash('sha1')
      .update(`${guid}${String(ord)}`)
      .digest('hex')
      .slice(0, 8),
    16,
  );

/** The package's notes with each card's position; a gymkana's are shuffled the same way every time. A card without a
 * priority goes with the p1, as in the author's decks built before priorities existed. */
export function placeNewCards(
  notes: readonly Note[],
  order: number,
  shuffled: boolean,
  label: string,
): Note[] {
  const cards = notes.flatMap((n) => n.cards.map((c) => ({ guid: n.guid, ord: c.ord })));
  if (shuffled) cards.sort((a, b) => shuffleKey(a.guid, a.ord) - shuffleKey(b.guid, b.ord));
  if (cards.length > PACKAGE_ROOM || (order + 1) * PACKAGE_ROOM > PRIORITY_ROOM) {
    throw new ImportError(
      'material',
      `${label}: el orden de las tarjetas nuevas admite hasta ${String(PACKAGE_ROOM)} tarjetas por mazo y ` +
        `${String(PRIORITY_ROOM / PACKAGE_ROOM)} mazos por certamen.`,
    );
  }
  const rank = new Map(cards.map((c, i) => [`${c.guid}\u001f${String(c.ord)}`, i]));
  return notes.map((n) => ({
    ...n,
    cards: n.cards.map((c) => ({
      ...c,
      position:
        (c.priority ?? 1) * PRIORITY_ROOM +
        order * PACKAGE_ROOM +
        rank.get(`${n.guid}\u001f${String(c.ord)}`)!,
    })),
  }));
}
