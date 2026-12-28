// «Tus ramos»: which courses the student studies on the site, and adding, taking out or completing one. What they are
// taking or passed in their career is the curriculum's (career.ts): a course already passed can be studied again.

import type { Catalog, CourseWithAssessments } from '@qv/schema';
import { courseHasMaterial } from '@qv/schema/http';
import type { StudyPreferences } from '@qv/schema/user';
import { myCoursesStrings } from './strings/myCourses.strings';

/** The database keeps at most this many in each list. */
export const MAX_CHOSEN_COURSES = 100;

export type Choice = Pick<
  StudyPreferences,
  'semester' | 'addedCourses' | 'removedCourses' | 'completedCourses' | 'takingCourses'
>;

/** What the student does with a course: study it (again, if it was completed), have completed it, or have taken it out. */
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

/** The courses left out of «Hoy» and «Tus ramos»: taken out, or completed and not added to study them again. */
export const leftOut = (
  choice: Pick<Choice, 'addedCourses' | 'removedCourses' | 'completedCourses'>,
) => [
  ...choice.removedCourses,
  ...choice.completedCourses.filter((id) => !choice.addedCourses.includes(id)),
];

export function courseStatus(choice: Choice, id: string): CourseStatus {
  if (choice.removedCourses.includes(id)) return 'out';
  return leftOut(choice).includes(id) ? 'completed' : 'studying';
}

/** The course goes last in its list, so it is kept when the list is full. */
const withLast = (list: readonly string[], id: string) =>
  [...without(list, id), id].slice(-MAX_CHOSEN_COURSES);

/** Studying a course or taking it out leaves its career as it was; completing it is passing it, and no longer studying it. */
export function setCourseStatus<T extends Choice>(prefs: T, id: string, status: CourseStatus): T {
  const next = {
    ...prefs,
    addedCourses: without(prefs.addedCourses, id),
    removedCourses: without(prefs.removedCourses, id),
  };
  if (status === 'studying') return { ...next, addedCourses: withLast(prefs.addedCourses, id) };
  if (status === 'out') return { ...next, removedCourses: withLast(prefs.removedCourses, id) };
  return {
    ...next,
    completedCourses: withLast(prefs.completedCourses, id),
    takingCourses: prefs.takingCourses && without(prefs.takingCourses, id),
  };
}

export const addCourse = <T extends Choice>(prefs: T, id: string): T =>
  setCourseStatus(prefs, id, 'studying');

/** No longer studied: a course being gone over goes back to the completed ones; any other is taken out. */
export const removeCourse = <T extends Choice>(prefs: T, id: string): T =>
  prefs.completedCourses.includes(id)
    ? { ...prefs, addedCourses: without(prefs.addedCourses, id) }
    : setCourseStatus(prefs, id, 'out');

/** «A, B y C», with «e» instead of «y» before an «i» sound. */
export function listText(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  const last = names.at(-1)!;
  const and = /^h?[iíIÍ](?![aeiouáéíóú])/i.test(last)
    ? myCoursesStrings.mine.andBeforeI
    : myCoursesStrings.mine.and;
  return `${names.slice(0, -1).join(', ')} ${and} ${last}`;
}
