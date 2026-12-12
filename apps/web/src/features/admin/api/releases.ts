// What «Publicaciones» reads, with its keys: the draft's overview, the checks of its texts and images for the review
// list, the impact of each deck, the changes one by one and the record.
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type {
  DeckImpact,
  ReleaseArticlePage,
  ReleaseCardPage,
  ReleaseOverview,
  ReleaseQuestionPage,
} from '@qv/schema';
import type { ApiClient } from '../../../shared/lib/api';
import type { AdminRepository } from './repository';

/** Every key starts with «release»: the admin mode shares them. */
export const releaseKeys = {
  overview: ['release', 'overview'] as const,
  log: ['release', 'log'] as const,
  /** The mutation key of publishing and undoing from their own popups. */
  running: ['release', 'running'] as const,
  checks: (fp: string) => ['release', 'checks', fp] as const,
  impact: (fp: string) => ['release', 'impact', fp] as const,
  studied: (fp: string) => ['release', 'studied', fp] as const,
  items: (fp: string, assessment: string, kind: string) =>
    ['release', 'items', fp, assessment, kind] as const,
};

export const overviewQuery = (api: ApiClient, enabled: boolean) =>
  queryOptions({
    queryKey: releaseKeys.overview,
    queryFn: ({ signal }) => api.releaseOverview(signal),
    enabled,
    staleTime: 30_000,
  });

/** The phrases of process in the draft's new texts and the new images the store does not have, checked by the
 * Worker in one call. */
export const checksQuery = (api: ApiClient, fingerprint: string | undefined) =>
  queryOptions({
    queryKey: releaseKeys.checks(fingerprint ?? ''),
    enabled: !!fingerprint,
    staleTime: Infinity,
    queryFn: ({ signal }) => api.releaseChecks(signal),
  });

/** How many students saw the decks that change, 300 decks per call. */
export const impactQuery = (
  admin: AdminRepository,
  overview: ReleaseOverview | undefined,
  ids: string[],
) =>
  queryOptions({
    queryKey: releaseKeys.impact(overview?.summary.fingerprint ?? ''),
    enabled: !!overview && ids.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const out = new Map<string, DeckImpact>();
      for (let i = 0; i < ids.length; i += 300) {
        for (const d of await admin.deckImpact(ids.slice(i, i + 300))) out.set(d.deckId, d);
      }
      return out;
    },
  });

/**
 * Which of these old notes (a changed GUID, a renumbered cloze) some student has progress on, 1000 per call: the
 * review blocks only those. Without notes to ask about there is nothing to read.
 */
export const studiedQuery = (admin: AdminRepository, fingerprint: string, guids: string[]) =>
  queryOptions({
    queryKey: releaseKeys.studied(fingerprint),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const out: string[] = [];
      for (let i = 0; i < guids.length; i += 1000) {
        out.push(...(await admin.studiedNotes(guids.slice(i, i + 1000))));
      }
      return out;
    },
  });

type ReleaseItemsPage = ReleaseCardPage | ReleaseArticlePage | ReleaseQuestionPage;

export const itemsQuery = (
  api: ApiClient,
  fingerprint: string,
  assessment: string,
  kind: 'card' | 'article' | 'question',
) =>
  infiniteQueryOptions({
    queryKey: releaseKeys.items(fingerprint, assessment, kind),
    initialPageParam: null as string | null,
    getNextPageParam: (last: ReleaseItemsPage) => last.next,
    staleTime: Infinity,
    queryFn: ({ pageParam, signal }): Promise<ReleaseItemsPage> =>
      kind === 'card'
        ? api.releaseCards(assessment, pageParam, signal)
        : kind === 'article'
          ? api.releaseArticles(assessment, pageParam, signal)
          : api.releaseQuestions(assessment, pageParam, signal),
  });

export const logQuery = (api: ApiClient) =>
  queryOptions({
    queryKey: releaseKeys.log,
    queryFn: ({ signal }) => api.releaseLog(signal),
    staleTime: 30_000,
  });
