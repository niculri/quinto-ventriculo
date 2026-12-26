// The title of «Publicaciones» and its two pages: what waits and what has happened.
import { NavLink } from 'react-router';
import { paths } from '../../../../shared/lib/paths';
import { AdminSectionTitle } from '../AdminSectionTitle';
import { publicationTabsStrings as s } from './strings/PublicationTabs.strings';

const tab = ({ isActive }: { isActive: boolean }) =>
  `-mb-px border-b-2 pt-1 pb-2.5 text-sm transition-colors ${
    isActive ? 'border-brand font-medium text-ink' : 'border-transparent text-muted hover:text-ink'
  }`;

export function PublicationTabs() {
  return (
    <>
      <AdminSectionTitle title={s.title} />
      <nav aria-label={s.tabs.label} className="mt-4 flex gap-x-6 border-b border-border">
        <NavLink to={paths.adminReleases} end className={tab}>
          {s.tabs.waiting}
        </NavLink>
        <NavLink to={paths.adminReleaseHistory} className={tab}>
          {s.tabs.history}
        </NavLink>
      </nav>
    </>
  );
}
