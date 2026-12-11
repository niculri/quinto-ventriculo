// The courses «Hoy» lists on the home page: those with a topic, week or lecture on, or with an answer, and not taken out
// of «Tus ramos».

import type { Catalog } from '@qv/schema';
import { buildAnkiTree, courseDeck, descendants } from '../../catalog/model/tree';
import type { AnkiTree, CourseDeckNode, DeckNode } from '../../catalog/model/tree';
import { anyOn } from '@qv/study';
import type { StudyPlan } from '@qv/study';

export function todayCourses(
  catalog: Catalog,
  plan: StudyPlan,
  removedCourses: readonly string[],
): CourseDeckNode[] {
  const tree = buildAnkiTree(catalog);
  const answered = new Set(plan.answeredDecks);
  const removed = new Set(removedCourses);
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

/** The decks of the tree outside the courses taken out of «Tus ramos». */
export const keptDecks = (tree: AnkiTree, removedCourses: readonly string[]): DeckNode[] =>
  tree.nodes.filter((n) => n.courseId === null || !removedCourses.includes(n.courseId));
