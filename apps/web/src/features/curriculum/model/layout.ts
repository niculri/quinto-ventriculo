// Where each course of the curriculum goes: a column per semester, two per year, the courses in their official order;
// every card the same size, so the whole map has its size before anything is drawn and nothing moves.
import type { CurriculumCourse, CurriculumCycle } from '@qv/schema/curriculum';
import type { CurriculumGraph } from './graph';

export const CARD = { width: 176, height: 80 } as const;
const ROW_GAP = 14;
const COLUMN_GAP = 48;
/** More between two years than between the two semesters of one. */
const YEAR_GAP = 80;
export const BANDS = { cycle: 28, year: 32, semester: 64 } as const;
const TOP = BANDS.cycle + BANDS.year + BANDS.semester;
const BOTTOM = 12;

export const yearOf = (semester: number) => Math.ceil(semester / 2);

export interface Point {
  x: number;
  y: number;
}

export interface CurriculumLayout {
  width: number;
  height: number;
  semesters: { semester: number; x: number; credits: number }[];
  years: { year: number; x: number; width: number; credits: number }[];
  cycles: { cycle: CurriculumCycle; x: number; width: number }[];
  card: ReadonlyMap<string, Point>;
}

const columnX = (semester: number) =>
  (semester - 1) * (CARD.width + COLUMN_GAP) + (yearOf(semester) - 1) * (YEAR_GAP - COLUMN_GAP);

export function curriculumLayout(
  courses: readonly CurriculumCourse[],
  cycles: readonly CurriculumCycle[],
): CurriculumLayout {
  const last = Math.max(1, ...courses.map((c) => c.semester));
  const rows = Math.max(1, ...courses.map((c) => c.position));
  const credits = (from: number, to: number) =>
    courses
      .filter((c) => c.semester >= from && c.semester <= to)
      .reduce((sum, c) => sum + c.credits, 0);
  const semesters = Array.from({ length: last }, (_, i) => ({
    semester: i + 1,
    x: columnX(i + 1),
    credits: credits(i + 1, i + 1),
  }));
  const span = (from: number, to: number) => ({
    x: columnX(from),
    width: columnX(Math.min(to, last)) + CARD.width - columnX(from),
  });
  const years = Array.from({ length: yearOf(last) }, (_, i) => ({
    year: i + 1,
    ...span(2 * i + 1, 2 * i + 2),
    credits: credits(2 * i + 1, 2 * i + 2),
  }));
  return {
    width: columnX(last) + CARD.width,
    height: TOP + rows * (CARD.height + ROW_GAP) - ROW_GAP + BOTTOM,
    semesters,
    years,
    cycles: cycles
      .filter((c) => yearOf(last) >= Math.min(...c.years))
      .map((c) => ({ cycle: c, ...span(2 * Math.min(...c.years) - 1, 2 * Math.max(...c.years)) })),
    card: new Map(
      courses.map((c) => [
        c.id,
        { x: columnX(c.semester), y: TOP + (c.position - 1) * (CARD.height + ROW_GAP) },
      ]),
    ),
  };
}

const right = (p: Point): Point => ({ x: p.x + CARD.width, y: p.y + CARD.height / 2 });
const left = (p: Point): Point => ({ x: p.x, y: p.y + CARD.height / 2 });

/** A curve from `a` to `b`, leaving and arriving level. */
export function curve(a: Point, b: Point): string {
  const c = Math.min(70, Math.max(10, (b.x - a.x) / 2));
  return `M${a.x} ${a.y}C${a.x + c} ${a.y} ${b.x - c} ${b.y} ${b.x} ${b.y}`;
}

export interface Trace {
  key: string;
  d: string;
  from: string;
  to: string;
  /** For the halves of a knot: which side is the course. */
  knot?: { id: string; side: 'from' | 'to' };
}

export interface Traces {
  lines: Trace[];
  /** Where each knot is drawn. */
  knots: ({ id: string } & Point)[];
}

/** Every line of the map: the direct arrows and, for each knot, a line from each source to it and from it to each target. */
export function traces(g: CurriculumGraph, layout: CurriculumLayout): Traces {
  const at = (id: string) => layout.card.get(id)!;
  const out: Trace[] = [];
  const points: Traces['knots'] = [];
  for (const [from, to] of g.direct) {
    out.push({ key: `${from}>${to}`, d: curve(right(at(from)), left(at(to))), from, to });
  }
  for (const k of g.knots) {
    const sources = k.sources.map((s) => ({ id: s, p: right(at(s)) }));
    const targets = k.targets.map((t) => ({ id: t, p: left(at(t)) }));
    const knot = {
      x: (Math.max(...sources.map((s) => s.p.x)) + Math.min(...targets.map((t) => t.p.x))) / 2,
      y: sources.reduce((n, s) => n + s.p.y, 0) / sources.length,
    };
    points.push({ id: k.id, ...knot });
    for (const s of sources) {
      out.push({
        key: `${s.id}>${k.id}`,
        d: curve(s.p, knot),
        from: s.id,
        to: k.id,
        knot: { id: k.id, side: 'from' },
      });
    }
    for (const t of targets) {
      out.push({
        key: `${k.id}>${t.id}`,
        d: curve(knot, t.p),
        from: k.id,
        to: t.id,
        knot: { id: k.id, side: 'to' },
      });
    }
  }
  return { lines: out, knots: points };
}

/** The ids of the courses of some semesters (a semester's or a year's buttons). */
export const coursesIn = (courses: readonly CurriculumCourse[], semesters: readonly number[]) =>
  courses.filter((c) => semesters.includes(c.semester)).map((c) => c.id);
