// The semester open in the site's menu: its courses with material, and under the open one its assessments.
import { useState } from 'react';
import { CalendarDays, ChevronRight } from 'lucide-react';
import type { Catalog, CourseWithAssessments, SemesterWithCourses } from '@qv/schema';
import { assessmentHasMaterial, courseHasMaterial } from '@qv/schema/http';
import { paths } from '../../../shared/lib/paths';
import { ListMark } from '../../catalog/components/AdminMarks';
import { hasPage } from '../../catalog/model/tree';
import type { AnkiTree, CourseDeckNode } from '../../catalog/model/tree';
import type { Where } from '../model/where';
import { AssessmentParts } from './AssessmentParts';
import { NavLink, Nested, icon } from './NavLink';
import { gymkanaDeck } from '../../catalog/model/gymkana';
import { CourseIcon } from '../../../shared/ui/CourseIcon';

export function SemesterBranch({
  catalog,
  semester,
  where,
  tree,
  pathname,
  onNavigate,
}: {
  catalog: Catalog;
  semester: SemesterWithCourses;
  where: Where;
  tree: AnkiTree;
  pathname: string;
  onNavigate?: (() => void) | undefined;
}) {
  // A course without material is not open in the menu, as a course made up: it does not exist.
  const course =
    semester.courses.find((c) => c.id === where.courseId && courseHasMaterial(catalog, c)) ?? null;
  const emoji = (c: CourseWithAssessments) => <CourseIcon emoji={c.emoji} className="size-4" />;
  return (
    <li>
      <NavLink
        to={paths.semester(semester.number)}
        active={pathname === paths.semester(semester.number)}
        inPath={course !== null}
        icon={<CalendarDays className={icon} aria-hidden="true" />}
        onNavigate={onNavigate}
      >
        {semester.name}
        <ListMark thing={['semester', semester.number]} />
      </NavLink>
      {/* Every course stays in sight; the open one shows its assessments under it, a step in. */}
      <Nested>
        {semester.courses
          .filter((c) => courseHasMaterial(catalog, c))
          .map((c) => (
            <li key={c.id}>
              <NavLink
                to={paths.course(c)}
                active={pathname === paths.course(c)}
                inPath={c.id === course?.id}
                icon={emoji(c)}
                onNavigate={onNavigate}
              >
                {c.name}
                <ListMark thing={['course', c.id]} holder={['semester', semester.number]} />
              </NavLink>
              {c.id === course?.id ? (
                <Nested>
                  <CourseAssessments
                    catalog={catalog}
                    course={c}
                    where={where}
                    tree={tree}
                    onNavigate={onNavigate}
                  />
                </Nested>
              ) : null}
            </li>
          ))}
      </Nested>
    </li>
  );
}

function CourseAssessments({
  catalog,
  course,
  where,
  tree,
  onNavigate,
}: {
  catalog: Catalog;
  course: CourseWithAssessments;
  where: Where;
  tree: AnkiTree;
  onNavigate?: (() => void) | undefined;
}) {
  const decks = tree.nodes.filter(
    (n): n is CourseDeckNode => n.depth === 3 && hasPage(n) && n.courseId === course.id,
  );
  const assessments = course.assessments.filter((a) => assessmentHasMaterial(catalog, a));
  // On the course's page every assessment is open; deeper, the one being read.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  return (
    <>
      {assessments.map((a) => {
        const inPath = a.id === where.assessmentId;
        const open = toggled[a.id] ?? (inPath || where.assessmentId === null);
        const deck = decks.find((d) => d.assessmentId === a.id) ?? null;
        return (
          <li key={a.id}>
            <button
              type="button"
              onClick={() => setToggled((t) => ({ ...t, [a.id]: !open }))}
              aria-expanded={open}
              className="mt-1 flex w-full items-center gap-2 rounded-md px-2.5 py-1 text-left text-meta font-semibold text-muted transition-colors hover:text-ink"
            >
              <span className="min-w-0 flex-1">
                {a.name}
                <ListMark thing={['assessment', a.id]} holder={['course', course.id]} />
              </span>
              <ChevronRight
                className={`size-3.5 flex-none transition-transform ${open ? 'rotate-90' : ''}`}
                aria-hidden="true"
              />
            </button>
            {open ? (
              <ul className="mt-0.5 space-y-0.5">
                <AssessmentParts
                  course={course}
                  assessment={a}
                  deck={deck}
                  gymkana={gymkanaDeck(tree, a.id)}
                  where={
                    inPath
                      ? where
                      : { ...where, tab: null, noteSlug: null, quizSlug: null, deckId: null }
                  }
                  onNavigate={onNavigate}
                />
              </ul>
            ) : null}
          </li>
        );
      })}
    </>
  );
}
