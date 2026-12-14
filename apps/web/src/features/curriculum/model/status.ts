// Each course of the curriculum as passed, studying or new, read from and written to «Tus ramos»: passed is completed,
// studying is what «Tus ramos» studies, and new is the rest.
import type { StudyPreferences } from '@qv/schema/user';
import { courseStatus, setCourseStatus } from '../../home/model/myCourses';

export type CurriculumStatus = 'passed' | 'studying' | 'new';

export type Choice = Pick<
  StudyPreferences,
  'semester' | 'addedCourses' | 'removedCourses' | 'completedCourses'
>;

/** What «Tus ramos» studies without being added: the courses of the catalog of the chosen semester, and the active ones. */
export interface CourseContext {
  /** The semester of each course of the catalog the student has. */
  catalogSemester: ReadonlyMap<string, number>;
  /** The courses of «Hoy». */
  active: ReadonlySet<string>;
}

const byDefault = (choice: Choice, id: string, ctx: CourseContext) => {
  const semester = ctx.catalogSemester.get(id);
  return semester !== undefined && (semester === choice.semester || ctx.active.has(id));
};

export function curriculumStatus(choice: Choice, id: string, ctx: CourseContext): CurriculumStatus {
  const status = courseStatus(choice, id);
  if (status === 'completed') return 'passed';
  if (status === 'out') return 'new';
  return choice.addedCourses.includes(id) || byDefault(choice, id, ctx) ? 'studying' : 'new';
}

const without = (list: readonly string[], id: string) => list.filter((x) => x !== id);

export interface StatusChange<T> {
  prefs: T;
  /** Whether a course «Tus ramos» studied by default (of «Hoy» or of the chosen semester) was taken out of it. */
  leftToday: boolean;
}

/**
 * The preferences with the course in `to`: passed goes to the completed ones, studying to the added ones unless «Tus
 * ramos» already studies it by default, and new leaves every list, but a course studied by default is taken out (or it
 * would still be studying).
 */
export function setCurriculumStatus<T extends Choice>(
  prefs: T,
  id: string,
  to: CurriculumStatus,
  ctx: CourseContext,
): StatusChange<T> {
  if (to === 'passed') return { prefs: setCourseStatus(prefs, id, 'completed'), leftToday: false };
  const cleared = {
    ...prefs,
    addedCourses: without(prefs.addedCourses, id),
    removedCourses: without(prefs.removedCourses, id),
    completedCourses: without(prefs.completedCourses, id),
  };
  if (!byDefault(prefs, id, ctx)) {
    return {
      prefs: to === 'studying' ? setCourseStatus(cleared, id, 'studying') : cleared,
      leftToday: false,
    };
  }
  return to === 'studying'
    ? { prefs: cleared, leftToday: false }
    : {
        prefs: setCourseStatus(prefs, id, 'out'),
        leftToday: curriculumStatus(prefs, id, ctx) === 'studying',
      };
}

/** Every course of `ids` in `to`. */
export function setGroupStatus<T extends Choice>(
  prefs: T,
  ids: readonly string[],
  to: CurriculumStatus,
  ctx: CourseContext,
): StatusChange<T> {
  let next = { prefs, leftToday: false };
  for (const id of ids) {
    if (curriculumStatus(next.prefs, id, ctx) === to) continue;
    const change = setCurriculumStatus(next.prefs, id, to, ctx);
    next = { prefs: change.prefs, leftToday: next.leftToday || change.leftToday };
  }
  return next;
}

/** The square of a course goes new → studying → passed → new. */
export const nextStatus = (s: CurriculumStatus): CurriculumStatus =>
  s === 'new' ? 'studying' : s === 'studying' ? 'passed' : 'new';

/** A semester's or a year's button: every course to `value`, or all back to new when they all are already. */
export const groupTarget = (
  statuses: readonly CurriculumStatus[],
  value: CurriculumStatus,
): CurriculumStatus => (statuses.length && statuses.every((s) => s === value) ? 'new' : value);

/** How many courses of a semester or a year are already `value`, out of how many it has. */
export interface GroupState {
  readonly done: number;
  readonly total: number;
}

export const groupState = (
  statuses: readonly CurriculumStatus[],
  value: CurriculumStatus,
): GroupState => ({ done: statuses.filter((s) => s === value).length, total: statuses.length });

/** A group's button is pressed when all its courses are `value`, half pressed (mixed) when only some are. */
export const groupPressed = ({ done, total }: GroupState): boolean | 'mixed' =>
  done === 0 ? false : done === total ? true : 'mixed';
