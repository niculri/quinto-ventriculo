// The draft of the e2e folder as the database gives it (db/tests/__tests__/release.integration.test.ts writes it), an API client that
// answers «Publicaciones» with it, and a task of the atlas as the API gives it.
import items from '../../e2e/content/release/items.json';
import summary from '../../e2e/content/release/summary.json';
import { ReleaseSummary } from '@qv/schema';
import type { ReleaseOverview, ReleaseTask } from '@qv/schema';
import { fakeApi } from './fakes/api';
import { NO_CURRICULUM_CHANGE, NO_PLATE_CHANGES } from '@qv/schema/release';

export const RELEASE_SUMMARY = ReleaseSummary.parse(summary);

/** The changes of each assessment and kind of the draft, by «assessment|kind». */
export const RELEASE_ITEMS: Record<string, unknown[]> = items;

export const RELEASE_OVERVIEW: ReleaseOverview = {
  supportedSchemaVersion: 1,
  summary: RELEASE_SUMMARY,
  browseIndexes: [],
  plates: NO_PLATE_CHANGES,
  curriculum: NO_CURRICULUM_CHANGE,
  task: null,
  suggestedAnnouncement: null,
};

export const releaseApi = (changes: Parameters<typeof fakeApi>[0] = {}) =>
  fakeApi({
    releaseOverview: async () => RELEASE_OVERVIEW,
    releaseChecks: async () => ({ phrases: [], missingImages: [] }),
    releaseLog: async () => ({ releases: [] }),
    ...changes,
  });

/** A task of the atlas: `terms` rows of plate_terms, `done` of them written; without rows, only its finish is left. */
export function atlasTask(
  o: Partial<ReleaseTask> & { terms?: number; doneTerms?: number } = {},
): ReleaseTask {
  const { terms = 0, doneTerms = 0, ...rest } = o;
  const tables = terms ? [{ table: 'plate_terms', total: terms, done: doneTerms }] : [];
  const undoing = rest.undoing ?? false;
  return {
    releaseId: 1,
    kind: 'publish',
    title: 'Anatomía I · Certamen 1',
    undoing,
    startedAt: '2026-12-01T15:00:00.000Z',
    startedBy: 'ana@ug.uchile.cl',
    total: terms,
    done: doneTerms,
    tables,
    stage: undoing
      ? doneTerms
        ? 'discarding'
        : 'discarded'
      : doneTerms < terms
        ? 'batches'
        : 'finish',
    ...rest,
  };
}
