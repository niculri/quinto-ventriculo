// Where each card goes, the size of the whole map before drawing it, and the lines between the cards.
import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../../../../test/fixtures/curriculum';
import { curriculumGraph } from '../graph';
import { CARD, coursesIn, curriculumLayout, curve, traces, yearOf } from '../layout';

const layout = curriculumLayout(CURRICULUM.courses, CURRICULUM.cycles);

describe('the layout', () => {
  it('the courses of some semesters, for their buttons', () => {
    const ids = coursesIn(CURRICULUM.courses, [1, 2]);
    expect(ids).toEqual(CURRICULUM.courses.filter((c) => c.semester <= 2).map((c) => c.id));
    expect(coursesIn(CURRICULUM.courses, [])).toEqual([]);
  });

  it('a column per semester, more space between years, the courses in their order, and the credits of each', () => {
    expect(layout.semesters.map((s) => s.x)).toEqual([0, 224, 480, 704]);
    expect(layout.card.get('quimica')).toEqual({ x: 0, y: 124 + 94 });
    expect(layout.width).toBe(704 + CARD.width);
    expect(layout.height).toBe(124 + 3 * 94 - 14 + 12);
    expect(layout.years).toEqual([
      { year: 1, x: 0, width: 400, credits: 28 },
      { year: 2, x: 480, width: 400, credits: 36 },
    ]);
    const bySemester = (n: number) =>
      CURRICULUM.courses.filter((c) => c.semester === n).reduce((sum, c) => sum + c.credits, 0);
    expect(layout.semesters.map((s) => s.credits)).toEqual([1, 2, 3, 4].map(bySemester));
    expect(layout.semesters[0]!.credits + layout.semesters[1]!.credits).toBe(28);
    expect(layout.cycles.map((c) => [c.cycle.name, c.x, c.width])).toEqual([
      ['Ciclo básico', 0, 400],
      ['Ciclo final', 480, 400],
    ]);
    expect([yearOf(1), yearOf(2), yearOf(3)]).toEqual([1, 1, 2]);
  });

  it('a cycle of years the curriculum does not reach is left out', () => {
    const short = curriculumLayout(
      CURRICULUM.courses.filter((c) => c.semester <= 2),
      CURRICULUM.cycles,
    );
    expect(short.cycles.map((c) => c.cycle.name)).toEqual(['Ciclo básico']);
  });

  it('every arrow is a line, and a knot is a line from each source and to each target', () => {
    const { lines, knots } = traces(curriculumGraph(CURRICULUM.courses), layout);
    expect(knots.map((k) => k.id)).toEqual(['knot:internado-a']);
    expect(lines.filter((l) => !l.knot)).toHaveLength(6);
    expect(lines.filter((l) => l.knot?.side === 'from').map((l) => l.from)).toEqual([
      'farmacologia',
      'fisiologia',
      'salud-publica',
    ]);
    expect(lines.filter((l) => l.knot?.side === 'to')).toHaveLength(3);
    expect(curve({ x: 0, y: 0 }, { x: 100, y: 10 })).toBe('M0 0C50 0 50 10 100 10');
  });
});
