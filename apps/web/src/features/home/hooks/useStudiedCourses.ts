// The courses the student studies, for the site's menu and the course's own button, with a way to add or take one out.
// Null while they load; none when they could not be read, so the menu never waits for them.
import type { CourseWithAssessments } from '@qv/schema';
import { useCatalog } from '../../catalog/hooks/useCatalog';
import { usePreferences, useSavePreferences, useStudyPlan } from '../../progress/queries';
import { courseContext, withCareer } from '../model/career';
import { addCourse, myCourses, removeCourse } from '../model/myCourses';

const NONE = { courses: [] as CourseWithAssessments[], toggle: null };

export function useStudiedCourses() {
  const catalog = useCatalog();
  const { prefs: saved, isError } = usePreferences();
  const plan = useStudyPlan();
  const save = useSavePreferences({ answers: false });
  if (isError || plan.isError || catalog.isError) return NONE;
  if (!catalog.data || !saved || !plan.data) return null;
  const prefs = save.isPending ? save.variables.to : saved;
  const context = courseContext(catalog.data, plan.data, prefs);
  const courses = myCourses(catalog.data, prefs, context.active).cards;
  return {
    courses,
    toggle: (id: string) => {
      const from = withCareer(prefs, context);
      const studied = courses.some((c) => c.id === id);
      save.mutate({ from: prefs, to: studied ? removeCourse(from, id) : addCourse(from, id) });
    },
  };
}
