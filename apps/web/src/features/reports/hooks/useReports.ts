// Sending, listing and resolving error reports.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useReportsRepository } from '../api/context';
import { myReportsQuery, openReportCountQuery, reportKeys, reportQueueQuery } from '../api/queries';
import type { NewReport, ResolveInput } from '../api/repository';

export function useSendReport() {
  const reports = useReportsRepository();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (report: NewReport) => reports.send(report),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: reportKeys.mine }),
        client.invalidateQueries({ queryKey: reportKeys.queue }),
      ]);
    },
  });
}

export function useMyReports() {
  const reports = useReportsRepository();
  return useQuery(myReportsQuery(reports));
}

export function useReportQueue() {
  const reports = useReportsRepository();
  return useQuery(reportQueueQuery(reports));
}

/** `enabled` only for an administrator: anybody else never asks. */
export function useOpenReportCount(enabled: boolean) {
  const reports = useReportsRepository();
  return useQuery(openReportCountQuery(reports, enabled));
}

function useAfter() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: reportKeys.queue }),
      client.invalidateQueries({ queryKey: reportKeys.mine }),
    ]);
}

export function useResolveReports() {
  const reports = useReportsRepository();
  const after = useAfter();
  return useMutation({
    mutationFn: (input: ResolveInput) => reports.resolve(input),
    onSettled: after,
  });
}

export interface BulkResolveResult {
  resolved: number;
  failed: number;
}

/** Resolves many report groups in one batch, invalidating the queue once after every request settles. */
export function useBulkResolveReports() {
  const reports = useReportsRepository();
  const after = useAfter();
  return useMutation({
    mutationFn: async (inputs: readonly ResolveInput[]): Promise<BulkResolveResult> => {
      const results = await Promise.allSettled(inputs.map((input) => reports.resolve(input)));
      const resolved = results.filter((r) => r.status === 'fulfilled').length;
      return { resolved, failed: results.length - resolved };
    },
    onSettled: after,
  });
}

export function useReopenReports() {
  const reports = useReportsRepository();
  const after = useAfter();
  return useMutation({
    mutationFn: (resolutionId: string) => reports.reopen(resolutionId),
    onSettled: after,
  });
}

export function useSetReportBlock() {
  const reports = useReportsRepository();
  const after = useAfter();
  return useMutation({
    mutationFn: ({ userId, blocked }: { userId: string; blocked: boolean }) =>
      reports.setBlocked(userId, blocked),
    onSettled: after,
  });
}
