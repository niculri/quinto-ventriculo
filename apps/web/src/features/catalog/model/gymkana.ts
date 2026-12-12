// An assessment's gymkana: its deck named «Gymkana» right under the assessment's, and the way back to its page from
// the deck's screens it opens.
import { GYMKANA_DECK_LABEL } from '@qv/schema';
import { paths } from '../../../shared/lib/paths';
import type { Crumb } from '../../../shared/ui/Breadcrumbs';
import { deckCrumbs, hasPage } from './tree';
import type { AnkiTree, CourseDeckNode, DeckNode } from './tree';

const isGymkana = (n: DeckNode): n is CourseDeckNode =>
  n.depth === 4 && n.label === GYMKANA_DECK_LABEL && n.assessmentId !== null && hasPage(n);

export function gymkanaDeck(tree: AnkiTree, assessmentId: string): CourseDeckNode | null {
  return (
    tree.nodes.find((n): n is CourseDeckNode => isGymkana(n) && n.assessmentId === assessmentId) ??
    null
  );
}

/** The page of an assessment's gymkana, if it has one. */
export function gymkanaPage(assessment: DeckNode): string | null {
  const deck = assessment.children.find(isGymkana);
  return deck ? paths.gymkana(deck.ref.course, deck.assessmentId!) : null;
}

/** The query the gymkana's page adds to the deck's screens it opens (studying, its cards, its statistics). */
export const FROM_GYMKANA = { from: 'gymkana' } as const;

/** What a screen opened from the gymkana's page passes on when it links to the deck's cards: the same query. */
export const fromOf = (search: URLSearchParams): Partial<typeof FROM_GYMKANA> =>
  search.get('from') === FROM_GYMKANA.from ? FROM_GYMKANA : {};

export interface GymkanaOrigin {
  /** The gymkana's page, on its first tab. */
  to: string;
  /** The screen's crumbs with «Gymkana» (its page) in place of the decks between the assessment and the screen. */
  crumbs: (last: Crumb) => Crumb[];
}

/**
 * Where a deck's screen opened from the gymkana's page goes back: only the gymkana's deck or its assessment's (whose
 * cards it opens), and always built from the deck, never taken from the address.
 */
export function gymkanaOrigin(node: DeckNode, search: URLSearchParams): GymkanaOrigin | null {
  if (search.get('from') !== FROM_GYMKANA.from) return null;
  const deck = node.depth === 3 ? node.children.find(isGymkana) : node;
  if (!deck || !isGymkana(deck)) return null;
  const to = paths.gymkana(deck.ref.course, deck.assessmentId!);
  return {
    to,
    crumbs: (last) => [...deckCrumbs(deck).slice(0, -2), { label: GYMKANA_DECK_LABEL, to }, last],
  };
}
