// What the administration pages read, with their keys: the site settings, access, usage and the unpublished log (the
// admin role is in `isAdmin.ts`).
import { queryOptions } from '@tanstack/react-query';
import type { ClientErrorPeriod, ServerRange } from '@qv/schema';
import type { ApiClient } from '../../../shared/lib/api';
import { catalogKeys } from '../../catalog/api/queries';
import { isAdminKey } from './isAdmin';
import type { AdminRepository } from './repository';

/** The admin mode keeps some of these (`features/adminMode`): their first element is part of that contract. */
export const adminKeys = {
  isAdmin: isAdminKey,
  siteSettings: ['site-settings'] as const,
  access: ['access-report'] as const,
  usage: ['usage-report'] as const,
  servers: (range: ServerRange) => ['servers', range] as const,
  awsCosts: ['aws-costs'] as const,
  accessAudit: ['access-audit'] as const,
  clientErrors: (days: number) => ['client-errors', days] as const,
  accountLabels: (ids: readonly string[]) => ['account-labels', ...ids] as const,
  cardQuality: (deckId: string) => ['card-quality', deckId] as const,
  unpublished: ['unpublished-log'] as const,
  /** After a change of the site settings the catalog is read again. */
  catalog: catalogKeys.catalog,
};

export const siteSettingsQuery = (api: ApiClient, enabled: boolean) =>
  queryOptions({
    queryKey: adminKeys.siteSettings,
    queryFn: ({ signal }) => api.siteSettings(signal),
    enabled,
  });

export const accessQuery = (admin: AdminRepository) =>
  queryOptions({ queryKey: adminKeys.access, queryFn: () => admin.accessReport() });

export const usageQuery = (api: ApiClient) =>
  queryOptions({
    queryKey: adminKeys.usage,
    queryFn: ({ signal }) => api.usage(signal),
    staleTime: 60_000,
  });

export const serversQuery = (api: ApiClient, range: ServerRange) =>
  queryOptions({
    queryKey: adminKeys.servers(range),
    queryFn: ({ signal }) => api.servers(range, signal),
    staleTime: 60_000,
  });

export const awsCostsQuery = (api: ApiClient) =>
  queryOptions({
    queryKey: adminKeys.awsCosts,
    queryFn: ({ signal }) => api.awsCosts(signal),
    staleTime: 60_000,
  });

export const accessAuditQuery = (api: ApiClient) =>
  queryOptions({
    queryKey: adminKeys.accessAudit,
    queryFn: ({ signal }) => api.accessAudit(signal),
    staleTime: 60_000,
  });

export const clientErrorsQuery = (api: ApiClient, days: ClientErrorPeriod) =>
  queryOptions({
    queryKey: adminKeys.clientErrors(days),
    queryFn: ({ signal }) => api.clientErrors(days, signal),
    staleTime: 60_000,
  });

export const cardQualityQuery = (api: ApiClient, deckId: string) =>
  queryOptions({
    queryKey: adminKeys.cardQuality(deckId),
    queryFn: ({ signal }) => api.cardQuality(deckId, signal),
    staleTime: 60_000,
  });

export const unpublishedQuery = (api: ApiClient) =>
  queryOptions({
    queryKey: adminKeys.unpublished,
    queryFn: ({ signal }) => api.unpublishedLog(signal),
  });
