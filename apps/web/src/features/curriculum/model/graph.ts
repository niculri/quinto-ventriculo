// The arrows of the curriculum: what each course requires and opens, the whole chain before and after a course, and
// the knots, where three or more courses with the same three or more requirements meet in one point.
import type { CurriculumCourse } from '@qv/schema/curriculum';

export interface Knot {
  id: string;
  sources: string[];
  targets: string[];
}

export interface CurriculumGraph {
  requires: ReadonlyMap<string, readonly string[]>;
  opens: ReadonlyMap<string, readonly string[]>;
  knots: readonly Knot[];
  /** The arrows drawn straight, from a course to another (those of the knots go through it). */
  direct: readonly (readonly [from: string, to: string])[];
}

export function curriculumGraph(courses: readonly CurriculumCourse[]): CurriculumGraph {
  const requires = new Map(courses.map((c) => [c.id, c.requires]));
  const opens = new Map<string, string[]>(courses.map((c) => [c.id, []]));
  for (const c of courses) for (const r of c.requires) opens.get(r)?.push(c.id);
  const groups = new Map<string, string[]>();
  for (const c of courses) {
    if (c.requires.length < 3) continue;
    const key = [...c.requires].sort().join(' ');
    groups.set(key, [...(groups.get(key) ?? []), c.id]);
  }
  const knots = [...groups]
    .filter(([, targets]) => targets.length >= 3)
    .map(([key, targets]) => ({ id: `knot:${targets[0]!}`, sources: key.split(' '), targets }));
  const inKnot = new Set(knots.flatMap((k) => k.targets));
  const direct = courses.flatMap((c) =>
    inKnot.has(c.id) ? [] : c.requires.map((r) => [r, c.id] as const),
  );
  return { requires, opens, knots, direct };
}

function reach(start: string, next: ReadonlyMap<string, readonly string[]>): Set<string> {
  const seen = new Set<string>();
  const stack = [...next.get(start)!];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...next.get(id)!);
  }
  return seen;
}

/** Every course that has to be passed before `id`. */
export const chainBefore = (g: CurriculumGraph, id: string) => reach(id, g.requires);

/** Every course `id` opens, directly or through others. */
export const chainAfter = (g: CurriculumGraph, id: string) => reach(id, g.opens);

/** What a selected course lights up: its chain before, its chain after, and which arrows join them. */
export interface Highlight {
  courses: ReadonlySet<string>;
  /** Whether the arrow `from → to` is part of the chain. */
  arrow(from: string, to: string): boolean;
}

export function highlightOf(g: CurriculumGraph, selected: string | null): Highlight | null {
  if (selected === null) return null;
  const before = new Set([selected, ...chainBefore(g, selected)]);
  const after = new Set([selected, ...chainAfter(g, selected)]);
  return {
    courses: new Set([...before, ...after]),
    arrow: (from, to) => (before.has(from) && before.has(to)) || (after.has(from) && after.has(to)),
  };
}

/** A knot's half from `source` is lit when some arrow from it to a target is; the half to `target`, the other way. */
export const knotLit = (h: Highlight, k: Knot) => ({
  from: (source: string) => k.targets.some((t) => h.arrow(source, t)),
  to: (target: string) => k.sources.some((s) => h.arrow(s, target)),
});
