// Each course of the curriculum as passed, studying (being taken) or new, and what changing it does to «Tus ramos».
import { isStudying } from '../../home/model/career';
import type { Career, CourseContext } from '../../home/model/career';
import { MAX_CHOSEN_COURSES, setCourseStatus } from '../../home/model/myCourses';
import type { Choice } from '../../home/model/myCourses';

export type CurriculumStatus = 'passed' | 'studying' | 'new';

export function curriculumStatus(career: Career<Choice>, id: string): CurriculumStatus {
  if (career.completedCourses.includes(id)) return 'passed';
  return career.takingCourses.includes(id) ? 'studying' : 'new';
}

const without = (list: readonly string[], id: string) => list.filter((x) => x !== id);

export interface StatusChange<T extends Choice> {
  prefs: Career<T>;
  /** Whether a course left «Tus ramos» with the change. */
  leftToday: boolean;
}

/** «Tus ramos» with the course or without it, in its lists only when it is not so by default. */
function setStudying<T extends Choice>(prefs: T, id: string, on: boolean, ctx: CourseContext): T {
  const cleared = {
    ...prefs,
    addedCourses: without(prefs.addedCourses, id),
    removedCourses: without(prefs.removedCourses, id),
  };
  if (isStudying(cleared, id, ctx) === on) return cleared;
  return setCourseStatus(cleared, id, on ? 'studying' : 'out');
}

/**
 * The course in `to`. «Tus ramos» follows only the start and the end of taking it: starting puts it there and stopping
 * takes it out; a course studied without taking it (one already passed, to go over it) stays.
 */
export function setCurriculumStatus<T extends Choice>(
  prefs: Career<T>,
  id: string,
  to: CurriculumStatus,
  ctx: CourseContext,
): StatusChange<T> {
  const from = curriculumStatus(prefs, id);
  const before = isStudying(prefs, id, ctx);
  const taking = without(prefs.takingCourses, id);
  const completed = without(prefs.completedCourses, id);
  const next = {
    ...prefs,
    takingCourses: to === 'studying' ? [...taking, id].slice(-MAX_CHOSEN_COURSES) : taking,
    completedCourses: to === 'passed' ? [...completed, id].slice(-MAX_CHOSEN_COURSES) : completed,
  };
  // «Tus ramos» has only courses of the catalog.
  if (!ctx.catalogSemester.has(id)) return { prefs: next, leftToday: false };
  const on = to === 'studying' || (from !== 'studying' && before);
  return { prefs: setStudying(next, id, on, ctx), leftToday: before && !on };
}

/** Every course of `ids` in `to`. */
export function setGroupStatus<T extends Choice>(
  prefs: Career<T>,
  ids: readonly string[],
  to: CurriculumStatus,
  ctx: CourseContext,
): StatusChange<T> {
  let next: StatusChange<T> = { prefs, leftToday: false };
  for (const id of ids) {
    if (curriculumStatus(next.prefs, id) === to) continue;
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
