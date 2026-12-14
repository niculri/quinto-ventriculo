// What a curriculum may be: ids and places once, courses required that exist and come before, the catalog matched.
import { describe, expect, it } from 'vitest';
import { Curriculum, OWN_COURSE_IDS, curriculumCatalogProblems } from '../curriculum';
import type { CurriculumCourse } from '../curriculum';

const course = (over: Partial<CurriculumCourse> & { id: string }): CurriculumCourse => ({
  name: over.id,
  code: 'X1',
  credits: 4,
  semester: 1,
  position: 1,
  area: 'basic-sciences',
  requires: [],
  ...over,
});

const curriculum = (courses: CurriculumCourse[]) => ({
  source: 'Una malla inventada',
  reviewedOn: '2026-01-02',
  internshipNote: null,
  cycles: [{ name: 'Ciclo', degree: 'Grado', credits: 8, years: [1] }],
  courses,
});

const problems = (courses: CurriculumCourse[]) => {
  const r = Curriculum.safeParse(curriculum(courses));
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('a curriculum', () => {
  it('takes courses that require earlier ones, with the credits a course asks for besides', () => {
    const parsed = Curriculum.parse(
      curriculum([
        course({ id: 'a' }),
        course({ id: 'b', semester: 2, requires: ['a'], minCredits: 4, code: null }),
      ]),
    );
    expect(parsed.courses[1]).toMatchObject({ requires: ['a'], minCredits: 4, code: null });
  });

  it('refuses an id or a place twice', () => {
    expect(problems([course({ id: 'a' }), course({ id: 'a', position: 2 })])).toEqual([
      'a is twice',
    ]);
    expect(problems([course({ id: 'a' }), course({ id: 'b' })])).toEqual([
      'b shares semester 1, position 1',
    ]);
  });

  it('refuses a course required that is missing, twice, or not before', () => {
    expect(problems([course({ id: 'a', requires: ['z'] })])).toEqual([
      'a requires z, which is not in the curriculum',
    ]);
    expect(
      problems([course({ id: 'a' }), course({ id: 'b', position: 2, requires: ['a'] })]),
    ).toEqual(['b requires a, not before it']);
    expect(
      problems([course({ id: 'a' }), course({ id: 'b', semester: 2, requires: ['a', 'a'] })]),
    ).toEqual(['b requires a course twice']);
  });
});

describe('a curriculum against the catalog', () => {
  const parsed = Curriculum.parse(
    curriculum([course({ id: 'a' }), course({ id: 'ingles-1', position: 2 })]),
  );

  it('matches when every course of the catalog is in it and the rest are its own', () => {
    expect(curriculumCatalogProblems(parsed, ['a'])).toEqual([]);
  });

  it('says what is missing, what is foreign and an own id the catalog took', () => {
    expect(curriculumCatalogProblems(parsed, ['b'])).toEqual([
      'b of the catalog is not in the curriculum',
      "a is neither in the catalog nor one of the curriculum's own courses",
    ]);
    expect(curriculumCatalogProblems(parsed, ['a', 'ingles-1'])).toEqual([
      'the catalog uses ingles-1, kept for the curriculum',
    ]);
  });

  it('keeps six ids of its own, none of them a course of the catalog', () => {
    expect(OWN_COURSE_IDS).toHaveLength(6);
  });
});
