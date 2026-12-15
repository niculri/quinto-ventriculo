// The courses «Hoy» lists on the home page: those with a topic, week or lecture on, or with an answer, and not taken out
// of «Tus ramos» nor completed.

import type { Catalog } from '@qv/schema';
import { buildAnkiTree, courseDeck, descendants } from '../../catalog/model/tree';
import type { AnkiTree, CourseDeckNode, DeckNode } from '../../catalog/model/tree';
import { anyOn } from '@qv/study';
import type { StudyPlan } from '@qv/study';

export function todayCourses(
  catalog: Catalog,
  plan: StudyPlan,
  leftOut: readonly string[],
): CourseDeckNode[] {
  const tree = buildAnkiTree(catalog);
  const answered = new Set(plan.answeredDecks);
  const removed = new Set(leftOut);
  return catalog.semesters
    .flatMap((s) => s.courses)
    .filter((c) => !removed.has(c.id))
    .map((c) => courseDeck(tree, c.id))
    .filter((n): n is CourseDeckNode => n !== null)
    .filter((n) => {
      const below = descendants(n);
      return anyOn(below, plan) || below.some((d) => answered.has(d.id));
    });
}

/** The ids of the courses of «Hoy»: the ones «Tus ramos» counts as active. */
export const activeCourses = (
  catalog: Catalog,
  plan: StudyPlan,
  leftOut: readonly string[],
): Set<string> => new Set(todayCourses(catalog, plan, leftOut).map((n) => n.ref.course.id));

/** The decks of the tree outside the courses taken out of «Tus ramos» or completed. */
export const keptDecks = (tree: AnkiTree, leftOut: readonly string[]): DeckNode[] =>
  tree.nodes.filter((n) => n.courseId === null || !leftOut.includes(n.courseId));
