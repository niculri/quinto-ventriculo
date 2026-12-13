// The reports' reads, with their keys: the student's own reports, the administrator's queue and how many are open.
import { queryOptions } from '@tanstack/react-query';
import type { ReportsRepository } from './repository';

/** The admin mode (features/adminMode) shares these keys with the site. */
export const reportKeys = {
  queue: ['report-queue'] as const,
  /** Under the queue's key: whatever reads the queue again reads this too. */
  openCount: ['report-queue', 'open-count'] as const,
  mine: ['my-reports'] as const,
};

export const myReportsQuery = (reports: ReportsRepository) =>
  queryOptions({ queryKey: reportKeys.mine, queryFn: () => reports.mine() });

export const reportQueueQuery = (reports: ReportsRepository) =>
  queryOptions({ queryKey: reportKeys.queue, queryFn: () => reports.queue() });

/** Only for an administrator; it is read again when the tab comes back into view. */
export const openReportCountQuery = (reports: ReportsRepository, enabled: boolean) =>
  queryOptions({
    queryKey: reportKeys.openCount,
    queryFn: () => reports.openCount(),
    enabled,
    refetchOnWindowFocus: true,
  });
