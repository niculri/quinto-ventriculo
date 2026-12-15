// The curriculum's read, with its key; null while none is published (the API's 404).
import { queryOptions } from '@tanstack/react-query';
import { ApiRequestError } from '../../../shared/lib/api';
import type { ApiClient } from '../../../shared/lib/api';
import { CONTENT_QUERY } from '../../../shared/lib/contentQuery';

export const curriculumQuery = (api: ApiClient) =>
  queryOptions({
    queryKey: ['curriculum'] as const,
    queryFn: async ({ signal }) => {
      try {
        return await api.curriculum(signal);
      } catch (e) {
        if (e instanceof ApiRequestError && e.status === 404) return null;
        throw e;
      }
    },
    staleTime: 30 * 60_000,
    meta: CONTENT_QUERY,
  });
