// Zod schemas of a content release: what the draft changes against what is published (as the content database's
// release functions give it), its review, and publishing and undoing.
import { z } from 'zod';
import { AnnouncementDraft, SuggestedAnnouncement } from './announcements';

/**
 * Goes up when a package needs a Worker that reads something new: the review blocks a draft the deployed Worker does
 * not understand (migrate → deploy → upload → publish).
 */
export const CONTENT_SCHEMA_VERSION = 1;

export const ReleaseOp = z.enum(['added', 'removed', 'changed', 'moved']);
export type ReleaseOp = z.infer<typeof ReleaseOp>;

/** `answer` may change the answer (the default when in doubt); `no_answer` does not change what has to be known. */
export const ReleaseClass = z.enum(['answer', 'no_answer', 'format', 'content']);
export type ReleaseClass = z.infer<typeof ReleaseClass>;

export const ReleaseMarkId = z.enum(['phone', 'answers', 'announcement']);
export type ReleaseMarkId = z.infer<typeof ReleaseMarkId>;

export const ReleaseMark = z.object({
  mark: ReleaseMarkId,
  checkedBy: z.string(),
  checkedAt: z.string(),
});
export type ReleaseMark = z.infer<typeof ReleaseMark>;

const count = z.number().int().nonnegative();

const ReleaseDeckChange = z.object({
  id: z.string(),
  name: z.string(),
  nameBefore: z.string().nullable(),
  op: z.enum(['added', 'removed', 'changed']),
  cardsBefore: count,
  cardsAfter: count,
  presetBefore: z.string().nullable(),
  presetAfter: z.string().nullable(),
});
type ReleaseDeckChange = z.infer<typeof ReleaseDeckChange>;

export const ReleaseAssessment = z.object({
  id: z.string(),
  courseId: z.string().nullable(),
  courseName: z.string().nullable(),
  semester: z.number().int().nullable(),
  name: z.string().nullable(),
  suggestedDate: z.string().nullable(),
  suggestedDateBefore: z.string().nullable(),
  articles: z.object({ added: count, removed: count, content: count, format: count }),
  questions: z.object({
    added: count,
    removed: count,
    answer: count,
    noAnswer: count,
    format: count,
    moved: count,
    keyChanged: count,
    /** A question only moved to another topic counts in `moved`, not here. */
    total: count,
  }),
  quizzes: z.array(
    z.object({ id: z.string(), title: z.string(), op: z.enum(['added', 'removed', 'changed']) }),
  ),
  cards: z.object({
    added: count,
    removed: count,
    moved: count,
    answer: count,
    noAnswer: count,
    format: count,
    notes: count,
  }),
  decks: z.array(ReleaseDeckChange),
  impactDecks: z.array(z.object({ id: z.string(), name: z.string().nullable(), cards: count })),
});
export type ReleaseAssessment = z.infer<typeof ReleaseAssessment>;

export const ReleaseFinding = z.object({
  rule: z.string(),
  assessmentId: z.string().nullable(),
  key: z.string(),
  detail: z.record(z.string(), z.unknown()),
});
export type ReleaseFinding = z.infer<typeof ReleaseFinding>;

export const ReleaseSummary = z.object({
  /** Changes whenever the draft's content does: the marks by hand are tied to it. */
  fingerprint: z.string().regex(/^[0-9a-f]{32}$/),
  schemaVersion: z.number().int().nullable(),
  unpublished: z.array(z.object({ kind: z.string(), id: z.string() })),
  marks: z.array(ReleaseMark),
  catalog: z.array(
    z.object({
      kind: z.enum(['semester', 'course', 'assessment']),
      id: z.string(),
      op: z.enum(['added', 'removed', 'changed']),
      before: z.record(z.string(), z.unknown()).nullable(),
      after: z.record(z.string(), z.unknown()).nullable(),
    }),
  ),
  noteTypes: z.array(
    z.object({ id: z.string(), name: z.string(), op: z.enum(['added', 'removed', 'changed']) }),
  ),
  presets: z.array(z.object({ name: z.string(), op: z.enum(['added', 'removed', 'changed']) })),
  /** The decks above the assessments, which no assessment lists. */
  decks: z.array(ReleaseDeckChange),
  assessments: z.array(ReleaseAssessment),
  findings: z.array(ReleaseFinding),
});
export type ReleaseSummary = z.infer<typeof ReleaseSummary>;

/** What the draft changes of «Atlas anatomía». */
export const ReleasePlates = z.object({
  added: z.number().int().nonnegative(),
  changed: z.number().int().nonnegative(),
  removed: z.number().int().nonnegative(),
  books: z.number().int().nonnegative(),
  vocabulary: z.boolean(),
  /**
   * Terms and plates of the draft that are not searchable yet, and words of plates that are gone still in its
   * dictionary: publishing waits for them.
   */
  pendingTerms: z.number().int().nonnegative().default(0),
  pendingPlates: z.number().int().nonnegative().default(0),
  unusedWords: z.number().int().nonnegative().default(0),
});
export type ReleasePlates = z.infer<typeof ReleasePlates>;

export const NO_PLATE_CHANGES: ReleasePlates = {
  added: 0,
  changed: 0,
  removed: 0,
  books: 0,
  vocabulary: false,
  pendingTerms: 0,
  pendingPlates: 0,
  unusedWords: 0,
};

/** Whether the draft's curriculum is new, different from the published one or gone; null: the same. */
export const ReleaseCurriculum = z.object({
  change: z.enum(['added', 'changed', 'removed']).nullable(),
});
export type ReleaseCurriculum = z.infer<typeof ReleaseCurriculum>;

export const NO_CURRICULUM_CHANGE: ReleaseCurriculum = { change: null };

/** A publication or an undo half done: how many atlas rows it moves and how many it moved, by table. */
export const ReleaseTask = z.object({
  releaseId: z.number().int().positive(),
  kind: z.enum(['publish', 'revert']),
  title: z.string(),
  /** Being discarded: only discarding goes on. */
  undoing: z.boolean(),
  startedAt: z.string(),
  startedBy: z.string(),
  total: count,
  done: count,
  tables: z.array(z.object({ table: z.string(), total: count, done: count })),
  /** `review`: the first batches find what changes in the atlas (total and done count the rows they read). */
  stage: z.enum(['review', 'batches', 'finish', 'discarding', 'discarded']),
});
export type ReleaseTask = z.infer<typeof ReleaseTask>;

export const ReleaseOverview = z.object({
  supportedSchemaVersion: z.number().int(),
  summary: ReleaseSummary,
  /** A draft whose only change is these indexes is not empty. */
  browseIndexes: z
    .array(z.object({ assessmentId: z.string(), op: z.enum(['added', 'removed', 'changed']) }))
    .default([]),
  /** A draft whose only change is the plates is not empty either. */
  plates: ReleasePlates.default(NO_PLATE_CHANGES),
  /** Nor one whose only change is the curriculum. */
  curriculum: ReleaseCurriculum.default(NO_CURRICULUM_CHANGE),
  /** A publication or an undo half done, which has to go on or be discarded before anything else. */
  task: ReleaseTask.nullable().default(null),
  /** The announcement the importer saved with the draft, proposed instead of the automatic one. */
  suggestedAnnouncement: SuggestedAnnouncement.nullable().default(null),
});
export type ReleaseOverview = z.infer<typeof ReleaseOverview>;

export const ReleaseItemKind = z.enum(['card', 'article', 'question']);
export type ReleaseItemKind = z.infer<typeof ReleaseItemKind>;

const Fields = z.record(z.string(), z.string());

export const ReleaseCardItem = z.object({
  guid: z.string(),
  op: ReleaseOp,
  classification: ReleaseClass.nullable(),
  changedFields: z.array(z.string()),
  code: z.string().nullable(),
  versionBefore: z.number().int().nullable(),
  versionAfter: z.number().int().nullable(),
  noteType: z
    .object({
      id: z.string(),
      name: z.string(),
      kind: z.enum(['normal', 'cloze']),
      occlusion: z.boolean(),
      fields: z.array(z.string()),
    })
    .nullable(),
  fieldsBefore: Fields.nullable(),
  fieldsAfter: Fields.nullable(),
  cards: z.array(
    z.object({
      ord: z.number().int().nonnegative(),
      op: ReleaseOp,
      deckBefore: z.string().nullable(),
      deckAfter: z.string().nullable(),
      deckNameBefore: z.string().nullable(),
      deckNameAfter: z.string().nullable(),
    }),
  ),
});
export type ReleaseCardItem = z.infer<typeof ReleaseCardItem>;

export const ReleaseArticleItem = z.object({
  id: z.string(),
  op: ReleaseOp,
  classification: ReleaseClass.nullable(),
  title: z.string(),
  titleBefore: z.string().nullable(),
  versionBefore: z.number().int().nullable(),
  practiceBefore: z.record(z.string(), z.unknown()).nullable(),
  practiceAfter: z.record(z.string(), z.unknown()).nullable(),
  sections: z.array(
    z.object({
      anchor: z.string(),
      title: z.string(),
      op: z.enum(['added', 'removed', 'changed']),
      before: z.string().nullable(),
      after: z.string().nullable(),
    }),
  ),
});
export type ReleaseArticleItem = z.infer<typeof ReleaseArticleItem>;

export const ReleaseQuestionItem = z.object({
  key: z.string(),
  quizId: z.string(),
  id: z.string(),
  op: ReleaseOp,
  classification: ReleaseClass.nullable(),
  keyChanged: z.boolean(),
  moved: z.boolean(),
  sectionBefore: z.string().nullable(),
  sectionAfter: z.string().nullable(),
  groupBefore: z.string().nullable(),
  groupAfter: z.string().nullable(),
  figuresChanged: z.boolean(),
  before: z.record(z.string(), z.unknown()).nullable(),
  after: z.record(z.string(), z.unknown()).nullable(),
});
export type ReleaseQuestionItem = z.infer<typeof ReleaseQuestionItem>;

const page = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), next: z.string().nullable() });
export const ReleaseCardPage = page(ReleaseCardItem);
export const ReleaseArticlePage = page(ReleaseArticleItem);
export const ReleaseQuestionPage = page(ReleaseQuestionItem);
export type ReleaseCardPage = z.infer<typeof ReleaseCardPage>;
export type ReleaseArticlePage = z.infer<typeof ReleaseArticlePage>;
export type ReleaseQuestionPage = z.infer<typeof ReleaseQuestionPage>;

export const ReleaseText = z.object({
  kind: z.enum(['article', 'quiz', 'question']),
  key: z.string(),
  assessmentId: z.string().nullable(),
  label: z.string(),
  text: z.string(),
});
export type ReleaseText = z.infer<typeof ReleaseText>;
export const ReleaseTextPage = page(ReleaseText);
export type ReleaseTextPage = z.infer<typeof ReleaseTextPage>;

/** Every new text and every new image key of the draft, as release_check_inputs() gives them. */
export const ReleaseCheckInputs = z.object({
  texts: z.array(ReleaseText),
  media: z.array(z.string()),
});
export type ReleaseCheckInputs = z.infer<typeof ReleaseCheckInputs>;

/** A phrase that only makes sense to whoever made the material, found in a new text. */
export const ReleasePhraseHit = z.object({
  key: z.string(),
  assessmentId: z.string().nullable(),
  label: z.string(),
  rule: z.string(),
  snippet: z.string(),
});
export type ReleasePhraseHit = z.infer<typeof ReleasePhraseHit>;

/** What the Worker found in the draft's new texts and images, for the review list. */
export const ReleaseCheckResult = z.object({
  phrases: z.array(ReleasePhraseHit),
  missingImages: z.array(z.string()),
});
export type ReleaseCheckResult = z.infer<typeof ReleaseCheckResult>;

export const DeckImpact = z.object({
  deckId: z.string(),
  studentsSeen: count,
  cardsSeen: count,
  studentsActive: count,
});
export type DeckImpact = z.infer<typeof DeckImpact>;

export const ReleaseMarks = z.object({ marks: z.array(ReleaseMark) });
export type ReleaseMarks = z.infer<typeof ReleaseMarks>;

const ReleaseTableChanges = z.record(
  z.string(),
  z.object({ insert: count, update: count, delete: count }),
);
type ReleaseTableChanges = z.infer<typeof ReleaseTableChanges>;

export const ReleaseChecks = z.object({
  blocking: count,
  pending: count,
  ready: z.boolean(),
  warnings: z.array(z.object({ rule: z.string(), title: z.string(), count })).max(100),
  marks: z.array(z.object({ mark: ReleaseMarkId, checkedBy: z.string().nullable() })).max(10),
});
export type ReleaseChecks = z.infer<typeof ReleaseChecks>;

/** Starts a publication: the atlas goes in batches (`ReleaseTask`), the rest in the finish. */
export const PublishRequest = z.object({
  fingerprint: z.string().regex(/^[0-9a-f]{32}$/),
  title: z.string().trim().min(1).max(300),
  checks: ReleaseChecks,
});
export type PublishRequest = z.infer<typeof PublishRequest>;

export const PublishStarted = z.object({
  id: z.number().int().positive(),
  title: z.string(),
  task: ReleaseTask,
});
export type PublishStarted = z.infer<typeof PublishStarted>;

/** A batch, the finish or a discard of the task of release `id`. */
export const ReleaseTaskRequest = z.object({ id: z.number().int().positive() });
export type ReleaseTaskRequest = z.infer<typeof ReleaseTaskRequest>;

export const PublishFinishRequest = ReleaseTaskRequest.extend({
  /** Saved after publishing, tied to the release. */
  announcement: AnnouncementDraft.refine((a) => a.kind !== 'site')
    .nullable()
    .default(null),
});
export type PublishFinishRequest = z.infer<typeof PublishFinishRequest>;

export const PublishResult = z.object({
  id: z.number().int().positive(),
  title: z.string(),
  publishedAt: z.string(),
  changes: ReleaseTableChanges,
});
export type PublishResult = z.infer<typeof PublishResult>;

/** What the panel gets: `failed` when the release went out and its announcement could not be saved (it can retry). */
export const PublishResponse = PublishResult.extend({
  announcement: z.enum(['none', 'saved', 'failed']),
});
export type PublishResponse = z.infer<typeof PublishResponse>;

export const RevertRequest = z.object({ id: z.number().int().positive() });
export type RevertRequest = z.infer<typeof RevertRequest>;

export const RevertResult = z.object({
  id: z.number().int().positive(),
  revertedAt: z.string(),
  changes: ReleaseTableChanges,
});
export type RevertResult = z.infer<typeof RevertResult>;

/** An undo with atlas rows starts a task; one without them is done at once. */
export const RevertStarted = z.object({ id: z.number().int().positive(), task: ReleaseTask });
export const RevertOutcome = z.union([RevertResult, RevertStarted]);
export type RevertOutcome = z.infer<typeof RevertOutcome>;

export const ReleaseRecord = z.object({
  id: z.number().int().positive(),
  status: z.enum(['published', 'reverted']),
  title: z.string(),
  schemaVersion: z.number().int(),
  publishedAt: z.string(),
  publishedBy: z.string(),
  revertedAt: z.string().nullable(),
  revertedBy: z.string().nullable(),
  changes: ReleaseTableChanges,
  canRevert: z.boolean(),
});
export type ReleaseRecord = z.infer<typeof ReleaseRecord>;

export const ReleaseLog = z.object({ releases: z.array(ReleaseRecord) });
export type ReleaseLog = z.infer<typeof ReleaseLog>;
