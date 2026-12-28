// Each course of the curriculum as passed, studying or new, and what changing it does to «Tus ramos»: a course being
// taken is studied there, and one already passed can be studied again.
import { describe, expect, it } from 'vitest';
import { defaultPreferences } from '../../../progress/api/repository';
import { withCareer } from '../../../home/model/career';
import type { CourseContext } from '../../../home/model/career';
import { addCourse, courseStatus, removeCourse } from '../../../home/model/myCourses';
import { CATALOG } from '../../../../test/fixtures/catalog';
import { CURRICULUM } from '../../../../test/fixtures/curriculum';
import {
  curriculumStatus,
  groupPressed,
  groupState,
  groupTarget,
  nextStatus,
  setCurriculumStatus,
  setGroupStatus,
} from '../status';

const ctx = (active: string[] = []): CourseContext => ({
  catalogSemester: new Map(
    CATALOG.semesters.flatMap((s) => s.courses).map((c) => [c.id, c.semester]),
  ),
  active: new Set(active),
});
const prefs = (semester: number | null = 2, c = ctx()) =>
  withCareer({ ...defaultPreferences('America/Santiago'), semester }, c);
const statuses = (p: ReturnType<typeof prefs>) =>
  Object.fromEntries(CURRICULUM.courses.map((x) => [x.id, curriculumStatus(p, x.id)]));

describe('the status of a course', () => {
  it('the chosen semester’s courses of the catalog and the active ones are studying; the rest, new', () => {
    const s = statuses(prefs(2, ctx(['anatomia-1'])));
    expect(s).toMatchObject({
      'anatomia-1': 'studying',
      'biologia-celular': 'studying',
      fisica: 'studying',
      'ingles-2': 'new',
      quimica: 'new',
    });
  });

  it('completed is passed, and taking a course out of «Tus ramos» does not change it', () => {
    const p = { ...prefs(2), completedCourses: ['quimica'], removedCourses: ['fisica'] };
    expect(statuses(p)).toMatchObject({ quimica: 'passed', fisica: 'studying' });
  });
});

describe('changing it', () => {
  it('passed goes to the completed ones; studying to those taken; new leaves them', () => {
    const c = ctx();
    let p = setCurriculumStatus(prefs(null), 'ingles-1', 'passed', c).prefs;
    expect(p.completedCourses).toEqual(['ingles-1']);
    p = setCurriculumStatus(p, 'ingles-2', 'studying', c).prefs;
    expect(p).toMatchObject({ takingCourses: ['ingles-2'], addedCourses: [] });
    const back = setCurriculumStatus(p, 'ingles-2', 'new', c);
    expect(back).toEqual({ prefs: { ...p, takingCourses: [] }, leftToday: false });
    expect(setCurriculumStatus(p, 'ingles-1', 'new', c).prefs.completedCourses).toEqual([]);
  });

  it('a course studied by default: studying adds nothing, new takes it out of «Tus ramos» and says it leaves «Hoy»', () => {
    const c = ctx(['anatomia-1']);
    const done = { ...prefs(2), takingCourses: ['biologia-celular'], completedCourses: ['fisica'] };
    expect(setCurriculumStatus(done, 'fisica', 'studying', c).prefs).toMatchObject({
      addedCourses: [],
      completedCourses: [],
    });
    expect(setCurriculumStatus(prefs(2, c), 'anatomia-1', 'new', c)).toMatchObject({
      prefs: { removedCourses: ['anatomia-1'] },
      leftToday: true,
    });
    expect(setCurriculumStatus(done, 'fisica', 'new', c).leftToday).toBe(false);
  });

  it('a group changes only what is not already so, and says whether one left «Hoy»', () => {
    const c = ctx();
    const all = setGroupStatus(prefs(2), ['biologia-celular', 'fisica', 'ingles-2'], 'new', c);
    expect(all.leftToday).toBe(true);
    expect(all.prefs.removedCourses).toEqual(['biologia-celular', 'fisica']);
    const passed = setGroupStatus(prefs(null), ['quimica', 'ingles-1'], 'passed', c).prefs;
    expect(passed.completedCourses).toEqual(['quimica', 'ingles-1']);
  });

  it('a course being taken is studied on the site, and stops being so when it is passed', () => {
    const c = ctx();
    const taken = setCurriculumStatus(prefs(null), 'anatomia-1', 'studying', c).prefs;
    expect(courseStatus(taken, 'anatomia-1')).toBe('studying');
    const passed = setCurriculumStatus(taken, 'anatomia-1', 'passed', c);
    expect(passed.leftToday).toBe(true);
    expect(courseStatus(passed.prefs, 'anatomia-1')).toBe('completed');
  });

  it('a course already passed is studied again without changing the curriculum', () => {
    const c = ctx();
    const passed = setCurriculumStatus(prefs(null), 'anatomia-1', 'passed', c).prefs;
    const again = addCourse(passed, 'anatomia-1');
    expect(curriculumStatus(again, 'anatomia-1')).toBe('passed');
    expect(courseStatus(again, 'anatomia-1')).toBe('studying');
    expect(removeCourse(again, 'anatomia-1')).toEqual(passed);
  });

  it('a course studied without taking it stays in «Tus ramos» when it is marked passed', () => {
    const c = ctx();
    const p = addCourse(prefs(null), 'anatomia-1');
    const passed = setCurriculumStatus(p, 'anatomia-1', 'passed', c);
    expect(passed).toMatchObject({
      prefs: { addedCourses: ['anatomia-1'], completedCourses: ['anatomia-1'] },
      leftToday: false,
    });
  });
});

describe('the buttons', () => {
  it('the square goes new → studying → passed → new', () => {
    expect([nextStatus('new'), nextStatus('studying'), nextStatus('passed')]).toEqual([
      'studying',
      'passed',
      'new',
    ]);
  });

  it('a semester goes to the value, or back to new when all already are', () => {
    expect(groupTarget(['passed', 'new'], 'passed')).toBe('passed');
    expect(groupTarget(['passed', 'passed'], 'passed')).toBe('new');
    expect(groupTarget([], 'studying')).toBe('studying');
  });

  it('a group button shows none, some or all of its courses in the value', () => {
    expect(groupState(['passed', 'new', 'studying'], 'passed')).toEqual({ done: 1, total: 3 });
    expect(groupPressed(groupState(['new', 'studying'], 'passed'))).toBe(false);
    expect(groupPressed(groupState(['passed', 'new'], 'passed'))).toBe('mixed');
    expect(groupPressed(groupState(['studying', 'studying'], 'studying'))).toBe(true);
    expect(groupPressed(groupState([], 'passed'))).toBe(false);
  });
});
