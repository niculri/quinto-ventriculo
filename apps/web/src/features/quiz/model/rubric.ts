// An essay's rubric on screen: its criteria grouped by part, in the order each part first appears, numbered as the keys
// 1–9 mark them, and the points of the ones marked.
import type { EssayCriterion } from '@qv/schema/quiz';

export interface RubricPart {
  /** null: the criteria without a part. */
  part: string | null;
  criteria: { criterion: EssayCriterion; number: number }[];
}

export function rubricParts(criteria: readonly EssayCriterion[]): RubricPart[] {
  const parts: RubricPart[] = [];
  for (const criterion of criteria) {
    const part = criterion.part ?? null;
    let group = parts.find((p) => p.part === part);
    if (!group) {
      group = { part, criteria: [] };
      parts.push(group);
    }
    group.criteria.push({ criterion, number: 0 });
  }
  let n = 0;
  for (const p of parts) for (const c of p.criteria) c.number = ++n;
  return parts;
}

/** The criteria in the order they are shown, so the key `n` marks the n-th. */
export const shownCriteria = (criteria: readonly EssayCriterion[]) =>
  rubricParts(criteria).flatMap((p) => p.criteria.map((c) => c.criterion));

/** The criteria marked, with one changed. */
export const toggled = (marked: readonly string[], id: string) =>
  marked.includes(id) ? marked.filter((x) => x !== id) : [...marked, id];
