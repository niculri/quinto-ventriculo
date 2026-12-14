// What «Publicaciones» shows: the draft's overview, its review list, the impact of each deck, the changes one by one
// and the record.

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { buildReview, progressGuids } from '@qv/release-review';
import type { ReviewList } from '@qv/release-review';
import type { ReleaseOverview } from '@qv/schema';
import { useApi } from '../../../shared/hooks/useApi';
import { useAdminRepository } from '../api/context';
import {
  checksQuery,
  impactQuery,
  itemsQuery,
  logQuery,
  overviewQuery,
  studiedQuery,
} from '../api/releases';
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

function useStudiedNotes(overview: ReleaseOverview) {
  const admin = useAdminRepository();
  const { summary } = overview;
  return useQuery(studiedQuery(admin, summary.fingerprint, progressGuids(summary)));
}

export function useReleaseReview(overview: ReleaseOverview): {
  review: ReviewList;
  errors: unknown[];
} {
  const fp = overview.summary.fingerprint;
  const checks = useReleaseChecks(fp);
  const studied = useStudiedNotes(overview);
  const review = buildReview({
    summary: overview.summary,
    browseIndexes: overview.browseIndexes,
    plates: overview.plates,
    curriculum: overview.curriculum,
    supportedSchemaVersion: overview.supportedSchemaVersion,
    missingImages: checks.data?.missingImages ?? null,
    phrases: checks.data?.phrases ?? null,
    studiedNotes: studied.data ?? null,
    today: santiagoToday(),
  });
  return { review, errors: [checks.error, studied.error].filter(Boolean) };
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
