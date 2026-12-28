// Tests «Tus ramos»: the semester ∪ the added ∪ those with something on − those taken out or completed, the status of
// a course, and «Próximamente».

import { describe, expect, it } from 'vitest';
import type { Catalog, CourseWithAssessments } from '@qv/schema';
import {
  MAX_CHOSEN_COURSES,
  addCourse,
  courseStatus,
  leftOut,
  listText,
  myCourses,
  removeCourse,
  setCourseStatus,
} from '../myCourses';

function course(id: string, semester: number, material: boolean): CourseWithAssessments {
  return {
    id,
    semester,
    name: id,
    emoji: '📘',
    assessments: material ? [{ notes: [{}], quizzes: [] }] : [],
  } as unknown as CourseWithAssessments;
}

const CATALOG = {
  semesters: [
    { number: 1, name: '1° Semestre', courses: [course('a1', 1, true), course('q1', 1, false)] },
    {
      number: 2,
      name: '2° Semestre',
      courses: [course('a2', 2, true), course('b2', 2, true), course('f2', 2, false)],
    },
    { number: 3, name: '3° Semestre', courses: [course('c3', 3, true)] },
  ],
  anki: { decks: [], presets: [], noteTypes: [] },
} as unknown as Catalog;

const none = {
  semester: null as number | null,
  addedCourses: [] as string[],
  removedCourses: [] as string[],
  completedCourses: [] as string[],
  takingCourses: null as string[] | null,
};
const ids = (xs: CourseWithAssessments[]) => xs.map((c) => c.id);

describe('«Tus ramos»', () => {
  it('nothing chosen and nothing on: empty, and every course with material can be added', () => {
    const r = myCourses(CATALOG, none, new Set());
    expect(ids(r.cards)).toEqual([]);
    expect(ids(r.soon)).toEqual([]);
    expect(ids(r.addable)).toEqual(['a1', 'a2', 'b2', 'c3']);
  });

  it('the semester: its courses with material as cards, the others in one line', () => {
    const r = myCourses(CATALOG, { ...none, semester: 2 }, new Set());
    expect(ids(r.cards)).toEqual(['a2', 'b2']);
    expect(ids(r.soon)).toEqual(['f2']);
    expect(ids(r.addable)).toEqual(['a1', 'c3']);
  });

  it('semester ∪ added ∪ with something on − taken out; the added ones last, in the order they were added', () => {
    const r = myCourses(
      CATALOG,
      { ...none, semester: 2, addedCourses: ['c3'], removedCourses: ['b2'] },
      new Set(['a1']),
    );
    expect(ids(r.cards)).toEqual(['a1', 'a2', 'c3']);
    expect(ids(r.addable)).toEqual(['b2']);
  });

  it('a course taken out stays out even with something on (only «Hoy» still shows it)', () => {
    const r = myCourses(CATALOG, { ...none, removedCourses: ['a1'] }, new Set(['a1']));
    expect(ids(r.cards)).toEqual([]);
    expect(ids(r.addable)).toContain('a1');
  });

  it('an id that is not in the catalog is left out', () => {
    const r = myCourses(CATALOG, { ...none, addedCourses: ['ramo-que-no-existe'] }, new Set());
    expect(ids(r.cards)).toEqual([]);
  });

  it('adding brings back what was taken out; taking out undoes what was added', () => {
    const removed = removeCourse({ ...none, semester: 2, addedCourses: ['c3'] }, 'c3');
    expect(removed).toEqual({ ...none, semester: 2, removedCourses: ['c3'] });
    const back = addCourse(removed, 'c3');
    expect(back).toEqual({ ...none, semester: 2, addedCourses: ['c3'] });
    expect(ids(myCourses(CATALOG, back, new Set()).cards)).toEqual(['a2', 'b2', 'c3']);
    const semester = addCourse(removeCourse({ ...none, semester: 2 }, 'a2'), 'a2');
    expect(ids(myCourses(CATALOG, semester, new Set()).cards)).toEqual(['b2', 'a2']);
    const two = addCourse(addCourse({ ...none, semester: 2 }, 'c3'), 'a1');
    expect(ids(myCourses(CATALOG, two, new Set()).cards)).toEqual(['a2', 'b2', 'c3', 'a1']);
  });

  it('no repeated ids, and never more than the database keeps', () => {
    let p = { ...none };
    for (let i = 0; i < MAX_CHOSEN_COURSES + 20; i++)
      p = removeCourse(addCourse(p, `r${i}`), `r${i}`);
    expect(p.removedCourses).toHaveLength(MAX_CHOSEN_COURSES);
    expect(new Set(p.removedCourses).size).toBe(MAX_CHOSEN_COURSES);
    expect(addCourse(addCourse(none, 'a1'), 'a1').addedCourses).toEqual(['a1']);
  });

  it('past the limit the oldest are forgotten, never the newest', () => {
    const last = `r${MAX_CHOSEN_COURSES + 4}`;
    let added = { ...none };
    let removed = { ...none };
    for (let i = 0; i < MAX_CHOSEN_COURSES + 5; i++) {
      added = addCourse(added, `r${i}`);
      removed = removeCourse(removed, `r${i}`);
    }
    const edges = (list: string[]) => [list[0], list.at(-1)];
    expect(edges(added.addedCourses)).toEqual(['r5', last]);
    expect(edges(removed.removedCourses)).toEqual(['r5', last]);
  });

  it('a course in both lists stays out: taking out wins over adding', () => {
    const both = { ...none, addedCourses: ['a1'], removedCourses: ['a1'] };
    const r = myCourses(CATALOG, both, new Set());
    expect(ids(r.cards)).toEqual([]);
    expect(ids(r.addable)).toContain('a1');
  });

  it('a completed course leaves «Tus ramos» like one taken out, even with something on, and can be added again', () => {
    const done = setCourseStatus({ ...none, semester: 2, addedCourses: ['c3'] }, 'c3', 'completed');
    expect(done).toEqual({ ...none, semester: 2, completedCourses: ['c3'] });
    const semester = setCourseStatus(done, 'a2', 'completed');
    const r = myCourses(CATALOG, semester, new Set(['a2']));
    expect(ids(r.cards)).toEqual(['b2']);
    expect(ids(r.addable)).toEqual(['a1', 'a2', 'c3']);
    expect(leftOut(semester)).toEqual(['c3', 'a2']);
    const back = addCourse(semester, 'c3');
    // Going over it: studied, and still completed.
    expect(back).toEqual({ ...semester, addedCourses: ['c3'] });
    expect(ids(myCourses(CATALOG, back, new Set()).cards)).toEqual(['b2', 'c3']);
    expect(courseStatus(back, 'c3')).toBe('studying');
    expect(removeCourse(back, 'c3')).toEqual(semester);
  });

  it('completing a course ends taking it; studying it or taking it out does not', () => {
    const p = { ...none, takingCourses: ['a1', 'b2'] };
    expect(setCourseStatus(p, 'a1', 'completed').takingCourses).toEqual(['b2']);
    expect(setCourseStatus(p, 'a1', 'studying').takingCourses).toEqual(['a1', 'b2']);
    expect(removeCourse(p, 'a1')).toMatchObject({
      removedCourses: ['a1'],
      takingCourses: ['a1', 'b2'],
    });
  });

  it('each course has one status: studying, completed or out (out wins over completed)', () => {
    const p = { ...none, removedCourses: ['a1'], completedCourses: ['a1', 'b2'] };
    expect(courseStatus(p, 'a1')).toBe('out');
    expect(courseStatus(p, 'b2')).toBe('completed');
    expect(courseStatus(p, 'c3')).toBe('studying');
    let full = { ...none };
    for (let i = 0; i < MAX_CHOSEN_COURSES + 3; i++)
      full = setCourseStatus(full, `r${i}`, 'completed');
    expect(full.completedCourses).toHaveLength(MAX_CHOSEN_COURSES);
    expect(full.completedCourses.at(-1)).toBe(`r${MAX_CHOSEN_COURSES + 2}`);
  });

  it('«Próximamente: A, B y C», with «e» before an «i» sound', () => {
    expect(listText(['Química', 'Matemáticas', 'Anatomía I'])).toBe(
      'Química, Matemáticas y Anatomía I',
    );
    expect(listText(['Matemáticas', 'Introducción a la profesión médica'])).toBe(
      'Matemáticas e Introducción a la profesión médica',
    );
    expect(listText(['Anatomía II', 'Histología y embriología'])).toBe(
      'Anatomía II e Histología y embriología',
    );
    expect(listText(['Física'])).toBe('Física');
    expect(listText([])).toBe('');
  });
});
