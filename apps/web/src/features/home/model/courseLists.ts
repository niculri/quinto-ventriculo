// «Opciones» → «Tus ramos»: the courses the student studies, those completed and those taken out, and the preferences
// with the changes not saved yet.

import type { Catalog, CourseWithAssessments } from '@qv/schema';
import type { StudyPreferences } from '@qv/schema/user';
import { courseStatus, myCourses, setCourseStatus } from './myCourses';
import type { CourseStatus } from './myCourses';

type Choice = Pick<
  StudyPreferences,
  'semester' | 'addedCourses' | 'removedCourses' | 'completedCourses'
>;

export type CourseLists = Record<CourseStatus, CourseWithAssessments[]>;

/** «Estudiando» is «Tus ramos» of the home page; the other two keep the order in which they were marked. */
export function courseLists(
  catalog: Catalog,
  choice: Choice,
  active: ReadonlySet<string>,
): CourseLists {
  const mine = myCourses(catalog, choice, active);
  const byId = new Map(catalog.semesters.flatMap((s) => s.courses).map((c) => [c.id, c]));
  const marked = (ids: readonly string[], status: CourseStatus) =>
    [...new Set(ids)]
      .filter((id) => courseStatus(choice, id) === status)
      .flatMap((id) => byId.get(id) ?? []);
  return {
    studying: [...mine.cards, ...mine.soon],
    completed: marked(choice.completedCourses, 'completed'),
    out: marked(choice.removedCourses, 'out'),
  };
}

/** The preferences with each change that is not already so: what «Guardar» saves. */
export function withStatuses<T extends Choice>(
  prefs: T,
  changes: ReadonlyMap<string, CourseStatus>,
): T {
  let next = prefs;
  for (const [id, status] of changes) {
    if (courseStatus(next, id) !== status) next = setCourseStatus(next, id, status);
  }
  return next;
}
