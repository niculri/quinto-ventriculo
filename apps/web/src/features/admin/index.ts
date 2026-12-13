// What the rest of the web uses of «Administración»: whether the viewer is an administrator, its sections by group for
// the site's menu and the number of open reports (its pages are loaded directly, never from here).
export { useIsAdmin } from './hooks/useIsAdmin';
export { ADMIN_GROUPS } from './sections';
export { OpenReportsBadge } from './components/reports/OpenReportsBadge';
