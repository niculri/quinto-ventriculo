// Tests which courses «Hoy» lists: one with something on or answered, unless the student took it out of their courses.
import { describe, expect, it } from 'vitest';
import { EMPTY_PLAN } from '@qv/study';
import type { StudyPlan } from '@qv/study';
import { CATALOG } from '../../../../test/fixtures/catalog';
import { todayCourses } from '../todayCourses';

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
});
