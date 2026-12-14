// What a new course lacks before it can be taken: its courses passed (studying does not count), its credits, and,
// without requirements, a semester no further than the one after the last course marked.
import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../../../../test/fixtures/curriculum';
import { curriculumProgress, isBlocked, missingFor } from '../eligibility';
import type { CurriculumStatus } from '../status';

const progressWith = (marked: Record<string, CurriculumStatus>) =>
  curriculumProgress(CURRICULUM, (id) => marked[id] ?? 'new');

describe('what can be taken', () => {
  it('with nothing marked, only the first semester', () => {
    const p = progressWith({});
    expect(p.lastSemester).toBe(0);
    expect(CURRICULUM.courses.filter((c) => !isBlocked(p, c.id)).map((c) => c.id)).toEqual([
      'anatomia-1',
      'quimica',
      'ingles-1',
    ]);
    expect(p.missing.get('fisica')).toEqual([{ kind: 'semester', semester: 2 }]);
    expect(p.available).toBe(3);
  });

  it('a course studying counts for the semester, not as passed', () => {
    const p = progressWith({ quimica: 'studying', 'anatomia-1': 'passed' });
    expect(p.missing.get('biologia-celular')).toEqual([
      { kind: 'course', id: 'quimica', name: 'Química', studying: true },
    ]);
    expect(isBlocked(p, 'fisica')).toBe(false);
    expect(p.missing.has('quimica')).toBe(false);
    expect(p).toMatchObject({
      passedCredits: 6,
      studying: 1,
      studyingCredits: 6,
      totalCredits: 64,
    });
  });

  it('what a course lacks is the same whatever is marked on it: as if it were new', () => {
    const marked: Record<string, CurriculumStatus> = {
      'anatomia-1': 'passed',
      quimica: 'studying',
      'biologia-celular': 'passed',
    };
    const lacks = [{ kind: 'course', id: 'quimica', name: 'Química', studying: true }];
    expect(missingFor(CURRICULUM, (id) => marked[id] ?? 'new', 'biologia-celular')).toEqual(lacks);
    marked['biologia-celular'] = 'new';
    expect(missingFor(CURRICULUM, (id) => marked[id] ?? 'new', 'biologia-celular')).toEqual(lacks);
    expect(progressWith(marked).missing.get('biologia-celular')).toEqual(lacks);
  });

  it('the credits asked for besides the courses', () => {
    const p = progressWith({
      fisiologia: 'passed',
      farmacologia: 'passed',
      'salud-publica': 'passed',
    });
    expect(p.missing.get('internado-a')).toEqual([{ kind: 'credits', need: 40, have: 18 }]);
  });
});
