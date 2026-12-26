// A page with its own menu of sections («Opciones», «Administración»): the breadcrumbs to the open section and, under
// them, the section with its title; its menu is a column beside it, tabs over it on the phone, none on wide screens.
import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { Breadcrumbs } from './Breadcrumbs';
import type { Crumb } from './Breadcrumbs';
import type { MenuGroup } from './SectionMenu';
import { SectionMenu } from './SectionMenu';
import { page } from './styles';

/** A page under a section links back to it. */
const crumbOf = ({ title, label, to }: MenuGroup['sections'][number], pathname: string): Crumb => ({
  label: title ?? label,
  ...(to === pathname ? {} : { to }),
});

export function SectionPage({
  crumbs,
  menuLabel,
  groups,
  children,
}: {
  /** Down to this page; the open section goes after them. */
  crumbs: Crumb[];
  menuLabel: string;
  groups: readonly MenuGroup[];
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const open = groups
    .flatMap((g) => g.sections)
    .filter((s) => pathname === s.to || pathname.startsWith(`${s.to}/`));
  return (
    <div className={page}>
      <Breadcrumbs items={[...crumbs, ...open.map((s) => crumbOf(s, pathname))]} />
      <div className="flex flex-col gap-5 md:flex-row md:gap-10 lg:block">
        <div className="lg:hidden">
          <SectionMenu label={menuLabel} groups={groups} />
        </div>
        <div className="@container min-w-0 md:flex-1">{children}</div>
      </div>
    </div>
  );
}
