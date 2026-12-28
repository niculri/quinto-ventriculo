// What the student is taking in their career, kept apart from what they study on the site (myCourses.ts). Until it is
// kept for the first time it is what the site studies: the chosen semester, the added and the active courses.
import type { Catalog } from '@qv/schema';
import type { StudyPlan } from '@qv/study';
import { leftOut } from './myCourses';
import type { Choice } from './myCourses';
import { activeCourses } from './todayCourses';

/** What «Tus ramos» studies without being added: the courses of the catalog of the chosen semester, and the active ones. */
export interface CourseContext {
  /** The semester of each course of the catalog the student has. */
  catalogSemester: ReadonlyMap<string, number>;
  /** The courses of «Hoy». */
  active: ReadonlySet<string>;
}

export const courseContext = (
  catalog: Catalog,
  plan: StudyPlan,
  choice: Choice,
): CourseContext => ({
  catalogSemester: new Map(
    catalog.semesters.flatMap((s) => s.courses).map((c) => [c.id, c.semester]),
  ),
  active: activeCourses(catalog, plan, leftOut(choice)),
});

/** Whether «Tus ramos» has the course: added, or by default and neither taken out nor completed. */
export function isStudying(choice: Choice, id: string, ctx: CourseContext): boolean {
  if (leftOut(choice).includes(id)) return false;
  if (choice.addedCourses.includes(id)) return true;
  const semester = ctx.catalogSemester.get(id);
  return semester !== undefined && (semester === choice.semester || ctx.active.has(id));
}

export type Career<T extends Choice> = T & { takingCourses: string[] };

/** The preferences with the courses taken written down, so that no change of «Tus ramos» moves them. */
export function withCareer<T extends Choice>(prefs: T, ctx: CourseContext): Career<T> {
  const taking =
    prefs.takingCourses ??
    [...new Set([...ctx.catalogSemester.keys(), ...prefs.addedCourses])].filter((id) =>
      isStudying(prefs, id, ctx),
    );
  return { ...prefs, takingCourses: taking };
}

/** Another semester: its courses are taken instead of the ones of the semester before, but for those already passed. */
export function chooseSemester<T extends Choice>(
  prefs: Career<T>,
  semester: number,
  ctx: CourseContext,
): Career<T> {
  const of = (n: number | null) =>
    [...ctx.catalogSemester].filter(([, s]) => s === n).map(([id]) => id);
  const before = of(prefs.semester);
  const now = of(semester).filter((id) => !prefs.completedCourses.includes(id));
  const kept = prefs.takingCourses.filter((id) => !before.includes(id) && !now.includes(id));
  return { ...prefs, semester, takingCourses: [...kept, ...now] };
}
