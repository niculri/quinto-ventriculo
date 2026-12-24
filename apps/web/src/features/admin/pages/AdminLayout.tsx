// «Administración»: the menu of its sections by group and the open one, only for administrators.
import { Outlet } from 'react-router';
import { paths } from '../../../shared/lib/paths';
import { Loading } from '../../../shared/ui/Loading';
import { NotFoundPage } from '../../../shared/ui/NotFoundPage';
import { SectionPage } from '../../../shared/ui/SectionPage';
import { useIsAdmin } from '../hooks/useIsAdmin';
import { ADMIN_GROUPS } from '../sections';
import { adminLayoutStrings as s } from './strings/AdminLayout.strings';

/** Stays mounted while the sections change, so the breadcrumbs and the menu do not move. */
export function AdminLayout() {
  const isAdmin = useIsAdmin();
  if (isAdmin.isPending) return <Loading />;
  if (!isAdmin.data) return <NotFoundPage />;
  return (
    <SectionPage
      crumbs={[
        { label: s.layout.home, to: paths.home },
        { label: s.layout.title, to: paths.admin },
      ]}
      menuLabel={s.layout.sections}
      groups={ADMIN_GROUPS}
    >
      <Outlet />
    </SectionPage>
  );
}
