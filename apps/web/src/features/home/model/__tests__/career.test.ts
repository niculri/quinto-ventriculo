// What the student is taking in their career: what the site studies until it is kept, and what another semester does.
import { describe, expect, it } from 'vitest';
import { defaultPreferences } from '../../../progress/api/repository';
import { chooseSemester, isStudying, withCareer } from '../career';
import type { CourseContext } from '../career';

const ctx: CourseContext = {
  catalogSemester: new Map([
    ['a1', 1],
    ['b1', 1],
    ['a2', 2],
    ['b2', 2],
  ]),
  active: new Set(['a1']),
};
const prefs = { ...defaultPreferences('America/Santiago'), semester: 2 as number | null };

describe('what the student is taking', () => {
  it('is what the site studies until it is kept: the semester, the added and the active ones', () => {
    const p = { ...prefs, addedCourses: ['ingles'], completedCourses: ['b2'] };
    expect(withCareer(p, ctx).takingCourses).toEqual(['a1', 'a2', 'ingles']);
  });

  it('once kept, «Tus ramos» does not change it', () => {
    const p = { ...prefs, takingCourses: ['a2'], addedCourses: ['b1'], removedCourses: ['a2'] };
    expect(withCareer(p, ctx).takingCourses).toEqual(['a2']);
    expect([isStudying(p, 'b1', ctx), isStudying(p, 'a2', ctx)]).toEqual([true, false]);
  });

  it('another semester brings its courses not passed yet, and keeps those of other semesters', () => {
    const p = { ...prefs, takingCourses: ['a2', 'b2', 'ingles'], completedCourses: ['a1'] };
    expect(chooseSemester(p, 1, ctx)).toMatchObject({
      semester: 1,
      takingCourses: ['ingles', 'b1'],
      completedCourses: ['a1'],
    });
  });
});
