// How the API reads the draft's release summary and publishes or reverts it.
import type {
  PublishResult,
  ReleaseCheckInputs,
  ReleaseChecks,
  ReleaseLog,
  ReleaseMark,
  RevertResult,
} from '@qv/schema';
import type { JsonBody } from './content';

export interface ReleaseRepository {
  summaryJson(): Promise<JsonBody>;
  browseIndexesJson(): Promise<JsonBody>;
  /** What the draft changes of «Atlas anatomía»: `ReleasePlates`. */
  platesJson(): Promise<JsonBody>;
  itemsJson(
    assessment: string,
    kind: 'card' | 'article' | 'question',
    after: string | null,
  ): Promise<JsonBody>;
  /** Every new text and every new image of the draft, for the review list's checks. */
  checkInputs(): Promise<ReleaseCheckInputs>;
  setMark(
    fingerprint: string,
    mark: 'phone' | 'answers' | 'announcement',
    checked: boolean,
    by: string,
  ): Promise<ReleaseMark[] | 'stale'>;
  publish(input: PublishInput): Promise<{ ok: true; result: PublishResult } | Refused>;
  revert(id: number, by: string): Promise<{ ok: true; result: RevertResult } | Refused>;
  log(): Promise<ReleaseLog>;
}

/** A type, not an interface: it goes as the `jsonb` argument of publish_release(). */
export type PublishInput = {
  fingerprint: string;
  title: string;
  schemaVersion: number;
  checks: ReleaseChecks;
  marks: ('announcement' | 'phone' | 'answers')[];
  by: string;
};

export type Refused = { ok: false; reason: string; detail: string | null };

const notConfigured = () => Promise.reject(new Error('The release repository is not configured'));

/** For a Worker without a draft to publish: the routes of the panel answer «no existe» before reaching it. */
export const NO_RELEASES: ReleaseRepository = {
  summaryJson: notConfigured,
  browseIndexesJson: notConfigured,
  platesJson: notConfigured,
  itemsJson: notConfigured,
  checkInputs: notConfigured,
  setMark: notConfigured,
  publish: notConfigured,
  revert: notConfigured,
  log: notConfigured,
};
