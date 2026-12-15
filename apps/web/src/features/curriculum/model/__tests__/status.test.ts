// Each course of the curriculum in «Tus ramos»: passed is completed, studying is «Estudiando», new is the rest, and
// changing one in the curriculum leaves «Opciones» → «Tus ramos» saying the same.
import { describe, expect, it } from 'vitest';
import { defaultPreferences } from '../../../progress/api/repository';
import { courseLists } from '../../../home/model/courseLists';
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
import type { CourseContext, CurriculumStatus } from '../status';

const ctx = (active: string[] = []): CourseContext => ({
  catalogSemester: new Map(
    CATALOG.semesters.flatMap((s) => s.courses).map((c) => [c.id, c.semester]),
  ),
  active: new Set(active),
});
const prefs = (semester: number | null = 2) => ({
  ...defaultPreferences('America/Santiago'),
  semester,
});
const statuses = (p: ReturnType<typeof prefs>, c = ctx()) =>
  Object.fromEntries(CURRICULUM.courses.map((x) => [x.id, curriculumStatus(p, x.id, c)]));

describe('the status of a course', () => {
  it('the chosen semester’s courses of the catalog and the active ones are studying; the rest, new', () => {
    const s = statuses(prefs(2), ctx(['anatomia-1']));
    expect(s).toMatchObject({
      'anatomia-1': 'studying',
      'biologia-celular': 'studying',
      fisica: 'studying',
      'ingles-2': 'new',
      quimica: 'new',
    });
  });

  it('completed is passed and taken out is new', () => {
    const p = { ...prefs(2), completedCourses: ['quimica'], removedCourses: ['fisica'] };
    expect(statuses(p)).toMatchObject({ quimica: 'passed', fisica: 'new' });
  });
});

describe('changing it', () => {
  it('passed goes to the completed ones; studying to the added ones; new leaves them', () => {
    const c = ctx();
    let p = setCurriculumStatus(prefs(null), 'ingles-1', 'passed', c).prefs;
    expect(p.completedCourses).toEqual(['ingles-1']);
    p = setCurriculumStatus(p, 'ingles-2', 'studying', c).prefs;
    expect(p.addedCourses).toEqual(['ingles-2']);
    const back = setCurriculumStatus(p, 'ingles-2', 'new', c);
    expect(back).toEqual({ prefs: { ...p, addedCourses: [] }, leftToday: false });
    expect(setCurriculumStatus(p, 'ingles-1', 'new', c).prefs.completedCourses).toEqual([]);
  });

  it('a course studied by default: studying adds nothing, new takes it out of «Tus ramos» and says it leaves «Hoy»', () => {
    const c = ctx(['anatomia-1']);
    const done = { ...prefs(2), completedCourses: ['fisica'] };
    expect(setCurriculumStatus(done, 'fisica', 'studying', c).prefs).toMatchObject({
      addedCourses: [],
      completedCourses: [],
    });
    expect(setCurriculumStatus(prefs(2), 'anatomia-1', 'new', c)).toMatchObject({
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

  it('studying in the curriculum is «Estudiando» in «Tus ramos», for every course of the catalog', () => {
    const c = ctx(['anatomia-1']);
    const steps: [string, CurriculumStatus][] = [
      ['fisica', 'passed'],
      ['biologia-celular', 'new'],
      ['anatomia-1', 'new'],
      ['anatomia-1', 'studying'],
      ['biologia-celular', 'studying'],
      ['fisica', 'new'],
    ];
    let p = prefs(2);
    for (const [id, to] of steps) {
      p = setCurriculumStatus(p, id, to, c).prefs;
      const lists = courseLists(CATALOG, p, c.active);
      for (const [catalogId] of c.catalogSemester) {
        const want = lists.studying.some((x) => x.id === catalogId)
          ? 'studying'
          : lists.completed.some((x) => x.id === catalogId)
            ? 'passed'
            : 'new';
        expect(curriculumStatus(p, catalogId, c), `${id} → ${to}: ${catalogId}`).toBe(want);
      }
    }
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
