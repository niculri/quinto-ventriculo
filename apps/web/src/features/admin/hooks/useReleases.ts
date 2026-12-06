// What «Publicaciones» shows: the draft's overview, its review list, the impact of each deck, the changes one by one
// and the record.

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { buildReview } from '@qv/release-review';
import type { ReviewList } from '@qv/release-review';
import type { ReleaseOverview } from '@qv/schema';
import { useApi } from '../../../shared/hooks/useApi';
import { useAdminRepository } from '../api/context';
import { checksQuery, impactQuery, itemsQuery, logQuery, overviewQuery } from '../api/releases';
import { santiagoToday } from '../model/releases';

export function useReleaseOverview(enabled: boolean) {
  const api = useApi();
  return useQuery(overviewQuery(api, enabled));
}

function useReleaseChecks(fingerprint: string | undefined) {
  const api = useApi();
  return useQuery(checksQuery(api, fingerprint));
}

export function useReleaseImpact(overview: ReleaseOverview) {
  const admin = useAdminRepository();
  const ids = [
    ...new Set(overview.summary.assessments.flatMap((a) => a.impactDecks.map((d) => d.id))),
  ];
  return useQuery(impactQuery(admin, overview, ids));
}

export function useReleaseReview(overview: ReleaseOverview): {
  review: ReviewList;
  errors: unknown[];
} {
  const fp = overview.summary.fingerprint;
  const checks = useReleaseChecks(fp);
  const review = buildReview({
    summary: overview.summary,
    browseIndexes: overview.browseIndexes,
    plates: overview.plates,
    supportedSchemaVersion: overview.supportedSchemaVersion,
    missingImages: checks.data?.missingImages ?? null,
    phrases: checks.data?.phrases ?? null,
    today: santiagoToday(),
  });
  return { review, errors: [checks.error].filter(Boolean) };
}

export function useReleaseItems(
  fingerprint: string,
  assessment: string,
  kind: 'card' | 'article' | 'question',
) {
  const api = useApi();
  return useInfiniteQuery(itemsQuery(api, fingerprint, assessment, kind));
}

export function useReleaseLog() {
  const api = useApi();
  return useQuery(logQuery(api));
}
