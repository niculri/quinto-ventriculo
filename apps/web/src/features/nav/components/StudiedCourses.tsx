// The courses the student studies, above «Medicina» in the site's menu: a shortcut to each one's page.
import { SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router';
import type { CourseWithAssessments } from '@qv/schema';
import { paths } from '../../../shared/lib/paths';
import { CourseIcon } from '../../../shared/ui/CourseIcon';
import { appNavStrings } from './strings/AppNav.strings';
import { NavLink } from './NavLink';

export function StudiedCourses({
  courses,
  openCourse,
  onNavigate,
}: {
  courses: readonly CourseWithAssessments[];
  /** The course of the page, in bold: the row of the page itself is the one in the semester's tree. */
  openCourse: string | null;
  onNavigate?: (() => void) | undefined;
}) {
  return (
    <li className="mb-2 border-b border-border pb-2">
      <div className="flex items-center justify-between pr-1">
        <p id="menu-studying" className="px-2.5 pt-1 pb-1 text-meta font-semibold text-muted">
          {appNavStrings.studying}
        </p>
        <Link
          to={paths.courseSettings}
          onClick={onNavigate}
          aria-label={appNavStrings.manage}
          title={appNavStrings.manage}
          className="flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
      <ul aria-labelledby="menu-studying" className="space-y-0.5">
        {courses.map((c) => (
          <li key={c.id}>
            <NavLink
              to={paths.course(c)}
              active={false}
              inPath={c.id === openCourse}
              icon={<CourseIcon emoji={c.emoji} className="size-4" />}
              onNavigate={onNavigate}
            >
              {c.name}
            </NavLink>
          </li>
        ))}
      </ul>
    </li>
  );
}
