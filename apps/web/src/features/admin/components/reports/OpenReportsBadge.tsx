// How many contents have open reports, beside «Reportes» and «Administración»: its place is kept while it loads and
// with none, so the menu does not move; only an administrator asks for it.
import { useOpenReportCount } from '../../../reports/hooks/useReports';
import { useIsAdmin } from '../../hooks/useIsAdmin';
import { openReportsBadgeStrings as s } from './strings/OpenReportsBadge.strings';

/** `descriptionId` is for the link's `aria-describedby`: its name stays «Reportes». */
export function OpenReportsBadge({ descriptionId }: { descriptionId: string }) {
  const isAdmin = useIsAdmin();
  const count = useOpenReportCount(isAdmin.data === true);
  const n = count.data ?? 0;
  return (
    <>
      <span
        aria-hidden="true"
        className={`ml-auto inline-flex h-5 min-w-8 flex-none items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums ${
          n > 0 ? 'bg-brand text-white dark:text-[#0a1316]' : ''
        }`}
      >
        {n > 0 ? s.count(n) : null}
      </span>
      <span id={descriptionId} hidden>
        {n > 0 ? s.open(n) : ''}
      </span>
    </>
  );
}
