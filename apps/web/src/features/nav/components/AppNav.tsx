// The menu of the whole app, on the left: its first rows (Inicio, La carrera…), the courses the student studies and
// «Medicina» with every semester; the open one shows its courses, and the open course its assessments with their notes, tests and decks.

import { CalendarDays } from 'lucide-react';
import { useLocation } from 'react-router';
import type { Catalog, CourseWithAssessments } from '@qv/schema';
import { paths } from '../../../shared/lib/paths';
import { ListMark } from '../../catalog/components/AdminMarks';
import { appNavStrings } from './strings/AppNav.strings';
import { catalogStrings } from '../../../shared/strings/catalog.strings';
import { useAnkiTree } from '../../catalog/hooks/useAnkiTree';
import type { AnkiTree } from '../../catalog/model/tree';
import { semesterHasMaterial } from '@qv/schema/http';
import { locate } from '../model/where';
import type { Where } from '../model/where';
import { useActiveInSight } from '../hooks/useActiveInSight';
import { NavLink, icon } from './NavLink';
import { SemesterBranch } from './SemesterBranch';
import { topLinks } from './topLinks';
import { StudiedCourses } from './StudiedCourses';
import { useStudiedCourses } from '../../home/hooks/useStudiedCourses';
import { AdminBranch, SettingsBranch } from './SectionBranches';

export function AppNav({ onNavigate }: { onNavigate?: (() => void) | undefined }) {
  const { pathname } = useLocation();
  const { catalog, tree } = useAnkiTree();
  const data = catalog.data ?? null;
  const where = locate(pathname, data, tree);
  const studied = useStudiedCourses();
  const navRef = useActiveInSight(pathname, data !== null && studied !== null);
  return (
    <nav ref={navRef} aria-label={appNavStrings.menu} className="text-meta leading-snug">
      {/* What was opened or closed by hand is forgotten on going to another page, but for the weeks of the notes
          (WeekMemoryProvider), kept while in the same assessment. */}
      <NavTree
        key={pathname}
        where={where}
        catalog={data}
        tree={tree}
        studied={studied?.courses ?? null}
        pathname={pathname}
        onNavigate={onNavigate}
      />
    </nav>
  );
}

function NavTree({
  where,
  catalog,
  tree,
  studied,
  pathname,
  onNavigate,
}: {
  where: Where;
  catalog: Catalog | null;
  tree: AnkiTree | null;
  /** Null while they load: «Medicina» waits for them, so it does not move down when they come. */
  studied: readonly CourseWithAssessments[] | null;
  pathname: string;
  onNavigate?: (() => void) | undefined;
}) {
  return (
    <ul className="space-y-0.5">
      {topLinks.map(({ to, label, Icon }, i) => (
        <li
          key={to}
          className={i === topLinks.length - 1 ? 'mb-2 border-b border-border pb-2' : undefined}
        >
          <NavLink
            to={to}
            active={pathname === to}
            icon={<Icon className={icon} aria-hidden="true" />}
            onNavigate={onNavigate}
          >
            {label}
          </NavLink>
        </li>
      ))}
      {where.settings ? (
        <SettingsBranch pathname={pathname} onNavigate={onNavigate} />
      ) : where.admin ? (
        <AdminBranch pathname={pathname} onNavigate={onNavigate} />
      ) : studied === null ? null : (
        <>
          {studied.length ? (
            <StudiedCourses courses={studied} openCourse={where.courseId} onNavigate={onNavigate} />
          ) : null}
          <Medicine
            where={where}
            catalog={catalog}
            tree={tree}
            pathname={pathname}
            onNavigate={onNavigate}
          />
        </>
      )}
    </ul>
  );
}

function Medicine({
  where,
  catalog,
  tree,
  pathname,
  onNavigate,
}: {
  where: Where;
  catalog: Catalog | null;
  tree: AnkiTree | null;
  pathname: string;
  onNavigate?: (() => void) | undefined;
}) {
  const semesters = catalog ? catalog.semesters.filter((s) => semesterHasMaterial(catalog, s)) : [];
  const semester = semesters.find((s) => s.number === where.semester) ?? null;
  return (
    <li>
      <p className="px-2.5 pt-1 pb-1 text-meta font-semibold text-muted">
        {appNavStrings.medicine}
      </p>
      <ul className="space-y-0.5">
        {semesters.map((s) =>
          catalog && tree && s.number === semester?.number ? (
            <SemesterBranch
              key={s.number}
              catalog={catalog}
              semester={s}
              where={where}
              tree={tree}
              pathname={pathname}
              onNavigate={onNavigate}
            />
          ) : (
            <li key={s.number}>
              <NavLink
                to={paths.semester(s.number)}
                active={false}
                icon={<CalendarDays className={icon} aria-hidden="true" />}
                onNavigate={onNavigate}
              >
                {s.name}
                <ListMark thing={['semester', s.number]} />
              </NavLink>
            </li>
          ),
        )}
        {catalog?.hiddenSemesters ? (
          <li className="px-2.5 py-1.5 text-xs text-muted">{catalogStrings.moreSemestersSoon}</li>
        ) : null}
      </ul>
    </li>
  );
}
