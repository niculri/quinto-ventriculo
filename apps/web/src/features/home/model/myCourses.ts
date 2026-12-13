// «Tus ramos» on the home page: which courses the student sees, and adding, taking out or completing a course.

import type { Catalog, CourseWithAssessments } from '@qv/schema';
import { courseHasMaterial } from '@qv/schema/http';
import type { StudyPreferences } from '@qv/schema/user';
import { myCoursesStrings } from './strings/myCourses.strings';

/** The database keeps at most this many in each list. */
export const MAX_CHOSEN_COURSES = 100;

type Choice = Pick<
  StudyPreferences,
  'semester' | 'addedCourses' | 'removedCourses' | 'completedCourses'
>;

/** What the student does with a course: study it, have completed it, or have taken it out. */
export type CourseStatus = 'studying' | 'completed' | 'out';

export interface MyCourses {
  cards: CourseWithAssessments[];
  soon: CourseWithAssessments[];
  addable: CourseWithAssessments[];
}

/**
 * The semester's and the active courses in the catalog's order, then the added ones in the order they were added (so
 * adding one moves nothing above it); a course taken out or completed stays out even when active.
 */
export function myCourses(
  catalog: Catalog,
  choice: Choice,
  active: ReadonlySet<string>,
): MyCourses {
  const added = new Set(choice.addedCourses);
  const removed = new Set(leftOut(choice));
  const all = catalog.semesters.flatMap((s) => s.courses);
  const byId = new Map(all.map((c) => [c.id, c]));
  const out: MyCourses = { cards: [], soon: [], addable: [] };
  const put = (course: CourseWithAssessments) =>
    (courseHasMaterial(catalog, course) ? out.cards : out.soon).push(course);
  for (const course of all) {
    if (removed.has(course.id) || added.has(course.id)) continue;
    if (course.semester === choice.semester || active.has(course.id)) put(course);
  }
  for (const id of new Set(choice.addedCourses)) {
    const course = byId.get(id);
    if (course && !removed.has(id)) put(course);
  }
  const mine = new Set([...out.cards, ...out.soon].map((c) => c.id));
  out.addable = all.filter((c) => !mine.has(c.id) && courseHasMaterial(catalog, c));
  return out;
}

const without = (list: readonly string[], id: string) => list.filter((x) => x !== id);

/** The courses left out of «Hoy» and «Tus ramos»: taken out or completed. */
export const leftOut = (choice: Pick<Choice, 'removedCourses' | 'completedCourses'>) => [
  ...choice.removedCourses,
  ...choice.completedCourses,
];

/** A course is in one list at most; were it in two, taken out wins over completed. */
export function courseStatus(choice: Choice, id: string): CourseStatus {
  if (choice.removedCourses.includes(id)) return 'out';
  return choice.completedCourses.includes(id) ? 'completed' : 'studying';
}

const LIST_OF = {
  studying: 'addedCourses',
  completed: 'completedCourses',
  out: 'removedCourses',
} as const satisfies Record<CourseStatus, keyof Choice>;

/** The course in the list of `status` (last, so it is kept when the list is full) and in no other. */
export function setCourseStatus<T extends Choice>(prefs: T, id: string, status: CourseStatus): T {
  const next = {
    ...prefs,
    addedCourses: without(prefs.addedCourses, id),
    removedCourses: without(prefs.removedCourses, id),
    completedCourses: without(prefs.completedCourses, id),
  };
  const list = LIST_OF[status];
  next[list] = [...next[list], id].slice(-MAX_CHOSEN_COURSES);
  return next;
}

export const addCourse = <T extends Choice>(prefs: T, id: string): T =>
  setCourseStatus(prefs, id, 'studying');

export const removeCourse = <T extends Choice>(prefs: T, id: string): T =>
  setCourseStatus(prefs, id, 'out');

/** «A, B y C», with «e» instead of «y» before an «i» sound. */
export function listText(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  const last = names.at(-1)!;
  const and = /^h?[iíIÍ](?![aeiouáéíóú])/i.test(last)
    ? myCoursesStrings.mine.andBeforeI
    : myCoursesStrings.mine.and;
  return `${names.slice(0, -1).join(', ')} ${and} ${last}`;
}
