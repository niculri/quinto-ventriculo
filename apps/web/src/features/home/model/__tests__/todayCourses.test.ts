// Tests which courses «Hoy» lists: one with something on or answered, unless the student took it out of their courses
// or completed it.
import { describe, expect, it } from 'vitest';
import { EMPTY_PLAN } from '@qv/study';
import type { StudyPlan } from '@qv/study';
import { CATALOG } from '../../../../test/fixtures/catalog';
import { leftOut } from '../myCourses';
import { activeCourses, keptDecks, todayCourses } from '../todayCourses';
import { buildAnkiTree } from '../../../catalog/model/tree';

const ids = (plan: StudyPlan, removed: readonly string[] = []) =>
  todayCourses(CATALOG, plan, removed).map((n) => n.ref.course.id);

const on: StudyPlan = { ...EMPTY_PLAN, activations: [{ deckId: '5', active: true }] };
const answered: StudyPlan = { ...EMPTY_PLAN, answeredDecks: ['20'] };

describe('the courses of «Hoy»', () => {
  it('are the ones with something on or answered', () => {
    expect(ids(EMPTY_PLAN)).toEqual([]);
    expect(ids(on)).toEqual(['anatomia-1']);
    expect(ids(answered)).toEqual(['anatomia-1']);
  });

  it('leave out a course taken out of «Tus ramos», though it is on or was answered', () => {
    expect(ids(on, ['anatomia-1'])).toEqual([]);
    expect(ids(answered, ['anatomia-1'])).toEqual([]);
    expect(ids(on, ['biologia-celular'])).toEqual(['anatomia-1']);
  });

  it('leave out a completed course the same, and its decks do not count as on', () => {
    const done = leftOut({
      addedCourses: [],
      removedCourses: [],
      completedCourses: ['anatomia-1'],
    });
    expect(ids(on, done)).toEqual([]);
    expect(ids(answered, done)).toEqual([]);
    const tree = buildAnkiTree(CATALOG);
    expect(keptDecks(tree, done).some((n) => n.courseId === 'anatomia-1')).toBe(false);
    expect(keptDecks(tree, []).some((n) => n.courseId === 'anatomia-1')).toBe(true);
  });
});

describe('the active courses', () => {
  it('are the ids of the courses of «Hoy»', () => {
    expect([...activeCourses(CATALOG, on, [])]).toEqual(['anatomia-1']);
    expect([...activeCourses(CATALOG, on, ['anatomia-1'])]).toEqual([]);
  });
});
