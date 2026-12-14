// How the API reads the draft's release summary and publishes or reverts it.
import type {
  PublishResult,
  PublishStarted,
  ReleaseCheckInputs,
  ReleaseChecks,
  ReleaseLog,
  ReleaseMark,
  ReleaseTask,
  RevertOutcome,
  RevertResult,
} from '@qv/schema';
import type { JsonBody } from './content';

export interface ReleaseRepository {
  summaryJson(): Promise<JsonBody>;
  browseIndexesJson(): Promise<JsonBody>;
  /** What the draft changes of «Atlas anatomía»: `ReleasePlates`. */
  platesJson(): Promise<JsonBody>;
  /** What the draft changes of the curriculum: `ReleaseCurriculum`. */
  curriculumJson(): Promise<JsonBody>;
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
  /** The publication or undo half done (`ReleaseTask`), or `null`. */
  taskJson(): Promise<JsonBody>;
  /** The announcement the importer saved with the draft (`SuggestedAnnouncement`), or `null`. */
  announcementJson(): Promise<string>;
  /** Starts a publication: the atlas rows go in batches with `step`, the rest with `publishFinish`. */
  publish(input: PublishInput): Promise<Done<PublishStarted>>;
  /** Undoes at once a publication without atlas rows; one with them starts a task. */
  revert(id: number, by: string): Promise<Done<RevertOutcome>>;
  /** A batch of the task of release `id`. */
  step(kind: TaskKind, id: number, by: string): Promise<Done<ReleaseTask>>;
  /** A batch back of the task of release `id`, until it is `discarded`. */
  discard(kind: TaskKind, id: number, by: string): Promise<Done<ReleaseTask>>;
  publishFinish(id: number, by: string): Promise<Done<PublishResult>>;
  revertFinish(id: number, by: string): Promise<Done<RevertResult>>;
  log(): Promise<ReleaseLog>;
}

export type TaskKind = ReleaseTask['kind'];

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
type Done<T> = { ok: true; result: T } | Refused;

const notConfigured = () => Promise.reject(new Error('The release repository is not configured'));

/** For a Worker without a draft to publish: the routes of the panel answer «no existe» before reaching it. */
export const NO_RELEASES: ReleaseRepository = {
  summaryJson: notConfigured,
  browseIndexesJson: notConfigured,
  platesJson: notConfigured,
  curriculumJson: notConfigured,
  itemsJson: notConfigured,
  checkInputs: notConfigured,
  setMark: notConfigured,
  taskJson: notConfigured,
  announcementJson: notConfigured,
  publish: notConfigured,
  revert: notConfigured,
  step: notConfigured,
  discard: notConfigured,
  publishFinish: notConfigured,
  revertFinish: notConfigured,
  log: notConfigured,
};
