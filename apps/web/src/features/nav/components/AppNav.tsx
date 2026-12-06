// The menu of the whole app, on the left: Inicio, the semester, the course, its assessments and their notes, tests and
// decks. Only the path to the page open unfolds; in an assessment, its other parts are always there.

import { CalendarDays, House, Images } from 'lucide-react';
import { useLocation } from 'react-router';
import type { Catalog } from '@qv/schema';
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
import { AdminBranch, SettingsBranch } from './SectionBranches';

export function AppNav({ onNavigate }: { onNavigate?: (() => void) | undefined }) {
  const { pathname } = useLocation();
  const { catalog, tree } = useAnkiTree();
  const data = catalog.data ?? null;
  const where = locate(pathname, data, tree);
  const navRef = useActiveInSight(pathname, data !== null);
  return (
    <nav ref={navRef} aria-label={appNavStrings.menu} className="text-[0.86rem] leading-snug">
      {/* What was opened or closed by hand is forgotten on going to another page, but for the weeks of the notes
          (WeekMemoryProvider), kept while in the same assessment. */}
      <NavTree
        key={pathname}
        where={where}
        catalog={data}
        tree={tree}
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
  const link = { onNavigate };
  return (
    <ul className="space-y-0.5">
      <li>
        <NavLink
          to={paths.home}
          active={pathname === paths.home}
          icon={<House className={icon} aria-hidden="true" />}
          {...link}
        >
          {appNavStrings.home}
        </NavLink>
      </li>
      <li className="mb-2 border-b border-border pb-2">
        <NavLink
          to={paths.plates}
          active={pathname === paths.plates}
          icon={<Images className={icon} aria-hidden="true" />}
          {...link}
        >
          {appNavStrings.plates}
        </NavLink>
      </li>
      {where.settings ? (
        <SettingsBranch pathname={pathname} onNavigate={onNavigate} />
      ) : where.admin ? (
        <AdminBranch pathname={pathname} onNavigate={onNavigate} />
      ) : catalog && semester && tree ? (
        <SemesterBranch
          catalog={catalog}
          semester={semester}
          where={where}
          tree={tree}
          pathname={pathname}
          onNavigate={onNavigate}
        />
      ) : (
        <>
          {semesters.map((s) => (
            <li key={s.number}>
              <NavLink
                to={paths.semester(s.number)}
                active={false}
                icon={<CalendarDays className={icon} aria-hidden="true" />}
                {...link}
              >
                {s.name}
                <ListMark thing={['semester', s.number]} />
              </NavLink>
            </li>
          ))}
          {catalog?.hiddenSemesters ? (
            <li className="px-2.5 py-1.5 text-xs text-muted">{catalogStrings.moreSemestersSoon}</li>
          ) : null}
        </>
      )}
    </ul>
  );
}
