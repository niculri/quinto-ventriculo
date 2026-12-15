// What a student can take: a new course with every course it requires passed (studying does not count), the credits it
// asks for, and, without requirements, no further than the semester after the last course marked.
import type { Curriculum, CurriculumCourse } from '@qv/schema/curriculum';
import type { CurriculumStatus } from './status';

export type Missing =
  | { kind: 'course'; id: string; name: string; studying: boolean }
  | { kind: 'credits'; need: number; have: number }
  | { kind: 'semester'; semester: number };

export interface CurriculumProgress {
  statuses: ReadonlyMap<string, CurriculumStatus>;
  passedCredits: number;
  studying: number;
  studyingCredits: number;
  totalCredits: number;
  /** The last semester with a course passed or studying; 0 with none. */
  lastSemester: number;
  /** What each new course lacks; empty for one that can be taken. */
  missing: ReadonlyMap<string, readonly Missing[]>;
  available: number;
}

function missingOf(
  course: CurriculumCourse,
  byId: ReadonlyMap<string, CurriculumCourse>,
  statusOf: (id: string) => CurriculumStatus,
  passedCredits: number,
  lastSemester: number,
): Missing[] {
  const out: Missing[] = course.requires
    .filter((r) => statusOf(r) !== 'passed')
    .map((r) => ({
      kind: 'course',
      id: r,
      name: byId.get(r)!.name,
      studying: statusOf(r) === 'studying',
    }));
  if (course.minCredits !== undefined && passedCredits < course.minCredits) {
    out.push({ kind: 'credits', need: course.minCredits, have: passedCredits });
  }
  if (!course.requires.length && course.semester > lastSemester + 1) {
    out.push({ kind: 'semester', semester: course.semester });
  }
  return out;
}

export function curriculumProgress(
  curriculum: Curriculum,
  statusOf: (id: string) => CurriculumStatus,
): CurriculumProgress {
  const byId = new Map(curriculum.courses.map((c) => [c.id, c]));
  const statuses = new Map(curriculum.courses.map((c) => [c.id, statusOf(c.id)]));
  const status = (id: string) => statuses.get(id)!;
  const sum = (s: CurriculumStatus) =>
    curriculum.courses.filter((c) => status(c.id) === s).reduce((n, c) => n + c.credits, 0);
  const passedCredits = sum('passed');
  const lastSemester = Math.max(
    0,
    ...curriculum.courses.filter((c) => status(c.id) !== 'new').map((c) => c.semester),
  );
  const missing = new Map<string, Missing[]>();
  for (const c of curriculum.courses) {
    if (status(c.id) !== 'new') continue;
    missing.set(c.id, missingOf(c, byId, status, passedCredits, lastSemester));
  }
  return {
    statuses,
    passedCredits,
    studying: curriculum.courses.filter((c) => status(c.id) === 'studying').length,
    studyingCredits: sum('studying'),
    totalCredits: curriculum.courses.reduce((n, c) => n + c.credits, 0),
    lastSemester,
    missing,
    available: [...missing.values()].filter((m) => !m.length).length,
  };
}

/**
 * What a course lacks to be taken, whatever the student marked on it (as if it were new): its details say it the same
 * way in every status, so they keep their height when the status changes.
 */
export const missingFor = (
  curriculum: Curriculum,
  statusOf: (id: string) => CurriculumStatus,
  id: string,
): readonly Missing[] =>
  curriculumProgress(curriculum, (x) => (x === id ? 'new' : statusOf(x))).missing.get(id)!;

/** A new course that cannot be taken yet: in red. */
export const isBlocked = (p: CurriculumProgress, id: string) => p.missing.get(id)!.length > 0;
