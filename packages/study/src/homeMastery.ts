// A course's mastery on the home page from the home_counts() and deck_progress() figures, only over what the student
// studies (chosen priorities, regions and sources).

import type { ByPriority, HomeDeckCounts } from '@qv/schema/user';
import { chosenFacets } from './facets';
import type { FacetFigure } from './facets';
import { chosenPart, PRIORITIES } from './priorities';
import type { Chosen } from './priorities';
import type { StudyData, TreeDeck } from './scheduler';

// Over the seen cards that are not suspended, of the chosen priorities, as masteryByDeck(): the suspended among them are
// all the suspended ones but the new ones, which deck_progress() counts.
export function courseMastery(
  progressList: StudyData['progress'],
  decks: readonly TreeDeck[],
  home: ReadonlyMap<string, HomeDeckCounts>,
  chosenOf: ReadonlyMap<string, Chosen>,
): number | null {
  const progress = new Map((progressList ?? []).map((p) => [p.deckId, p]));
  let sum = 0;
  let count = 0;
  for (const d of decks) {
    const h = home.get(d.id);
    if (!h) continue;
    const chosen = chosenOf.get(d.id)!;
    const p = progress.get(d.id);
    const by = h.byPriority;
    if (!by) {
      count += Math.max(0, h.seen - Math.max(0, h.suspended - (p?.newSuspended ?? 0)));
      sum += h.recall;
      continue;
    }
    const on = (of: ByPriority, f: FacetFigure[] | undefined) => chosenFacets(of, f, chosen);
    const seen = on(by.seen, figures(h.byFacet, 'seen'));
    const suspended = on(by.suspended, figures(h.byFacet, 'suspended'));
    const newSuspended = p?.newSuspendedByPriority
      ? on(p.newSuspendedByPriority, figures(p.byFacet, 'newSuspended'))
      : undefined;
    for (const k of PRIORITIES.filter((x) => chosen.priorities.has(x))) {
      const fresh = newSuspended?.[k - 1] ?? 0;
      count += Math.max(0, seen[k - 1]! - Math.max(0, suspended[k - 1]! - fresh));
    }
    sum += chosenPart(on(by.recall, figures(h.byFacet, 'recall')), chosen);
  }
  return count === 0 ? null : sum / count;
}

/** One figure of a list by region and source, as chosenFacets() takes it. */
export function figures<K extends string>(
  list:
    | readonly ({ region: string | null; source: string | null } & Record<K, ByPriority>)[]
    | undefined,
  key: K,
): FacetFigure[] | undefined {
  return list?.map((f) => ({ region: f.region, source: f.source, by: f[key] }));
}
