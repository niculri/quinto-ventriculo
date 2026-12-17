// A page with its own menu of sections («Opciones», «Administración»): the menu on the left from the top, and the
// breadcrumbs, the title and the open section beside it; tabs under the title on the phone, none on wide screens.
import type { ReactNode } from 'react';
import { Breadcrumbs } from './Breadcrumbs';
import type { MenuGroup } from './SectionMenu';
import { SectionMenu } from './SectionMenu';
import { page, pageTitle } from './styles';

export function SectionPage({
  crumbs,
  title,
  menuLabel,
  groups,
  children,
}: {
  crumbs: Parameters<typeof Breadcrumbs>[0]['items'];
  title: string;
  menuLabel: string;
  groups: readonly MenuGroup[];
  children: ReactNode;
}) {
  return (
    <div className={`${page} flex flex-col md:flex-row md:gap-10 lg:block`}>
      <div className="order-3 mt-6 md:order-none md:mt-0 md:pt-1 lg:hidden">
        <SectionMenu label={menuLabel} groups={groups} />
      </div>
      <div className="contents md:block md:min-w-0 md:flex-1">
        <div className="order-1">
          <Breadcrumbs items={crumbs} />
        </div>
        <h1 className={`order-2 ${pageTitle}`}>{title}</h1>
        <div className="order-4 mt-6 min-w-0">{children}</div>
      </div>
    </div>
  );
}
