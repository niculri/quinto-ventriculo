// «Uso»'s figures from the API, kept every 10 minutes, and «Recalcular», which computes them now.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UsageReport } from '@qv/schema';
import { useApi } from '../../../shared/hooks/useApi';
import { adminKeys, usageQuery } from '../api/queries';

export function useUsageReport() {
  const api = useApi();
  return useQuery(usageQuery(api));
}

export function useRefreshUsage() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.refreshUsage(),
    onSuccess: (report) => {
      client.setQueryData<UsageReport>(adminKeys.usage, report);
    },
  });
}
