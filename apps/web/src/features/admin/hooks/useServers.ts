// How the site runs on AWS, for the period chosen; the one shown stays while the other one comes.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ServerRange } from '@qv/schema';
import { useApi } from '../../../shared/hooks/useApi';
import { serversQuery } from '../api/queries';

export function useServers(range: ServerRange) {
  const api = useApi();
  return useQuery({ ...serversQuery(api, range), placeholderData: keepPreviousData });
}
