// «Publicaciones» piece by piece: what the importer uploads as the next version of a piece, and what the panel publishes,
// restores or withdraws.
import { z } from 'zod';
import { CardIndexNote } from '../anki/browseIndex';
import {
  AnkiDeckRecord,
  AnkiNoteTypeRecord,
  AnkiPresetRecord,
  DeckId,
  ImportedAnkiNote,
} from '../anki/flashcards';
import { GymkanaMeta } from '../anki/gymkana';
import { Assessment, Course, Semester } from '../content/content';
import { Curriculum } from '../curriculum/curriculum';
import { ImportedNote } from '../importer/bundle';
import type { ContentBundle } from '../importer/bundle';
import { ImportedQuiz } from '../quiz/quizzes';
import { AnnouncementDraft } from '../release/announcements';

/** The importer's key: its requests come from nobody's session. */
export const IMPORT_KEY_HEADER = 'X-QV-Import-Key';

/** The biggest test today is a third of this. */
export const PIECE_BODY_BYTES = 16 * 1024 * 1024;

const CourseDocument = Course.extend({
  semesterName: Semester.shape.name,
  assessments: z.array(Assessment),
}).refine((c) => c.assessments.every((a) => a.courseId === c.id), 'evaluación de otro ramo');
export type CourseDocument = z.infer<typeof CourseDocument>;

const QuizDocument = ImportedQuiz.refine((q) => {
  const ids = q.sections.flatMap((s) => s.groups.flatMap((g) => g.questions.map((x) => x.id)));
  return new Set(ids).size === ids.length;
}, 'pregunta repetida');

/** A note of a deck with the cards it has there; `index` is what the card browser's file says of it. */
const DeckNote = ImportedAnkiNote.omit({ hash: true, updatedAt: true, media: true })
  .extend({
    index: CardIndexNote.omit({
      guid: true,
      noteTypeId: true,
      tags: true,
      code: true,
      version: true,
      createdAt: true,
      cards: true,
    }),
  })
  .refine((n) => n.cards.length > 0, 'nota sin tarjetas');

/** A deck that has cards, with the containers above it. */
const DeckDocument = z
  .object({
    id: DeckId,
    title: z.string().min(1),
    courseId: z.string(),
    assessmentId: z.string(),
    position: z.number().int(),
    gymkana: GymkanaMeta.nullable(),
    decks: z.array(AnkiDeckRecord).min(1),
    notes: z.array(DeckNote).min(1),
  })
  .refine((d) => new Set(d.notes.map((n) => n.guid)).size === d.notes.length, 'nota repetida')
  .refine(
    (d) => d.notes.every((n) => n.cards.every((c) => c.deckId === d.id)),
    'tarjeta de otro mazo',
  );
export type DeckDocument = z.infer<typeof DeckDocument>;

/** What every deck shares. */
const CardDesignDocument = z.object({
  id: z.literal('shared'),
  title: z.string().min(1),
  position: z.number().int(),
  noteTypes: z.array(AnkiNoteTypeRecord).min(1),
  presets: z.array(AnkiPresetRecord),
});

const CurriculumDocument = z.object({
  id: z.literal('malla'),
  title: z.string().min(1),
  position: z.number().int(),
  curriculum: Curriculum,
});

const Upload = z.object({
  schemaVersion: z.number().int().min(1),
  media: z.array(z.string().max(300)).max(20_000).default([]),
  by: z.string().trim().min(1).max(200),
});

export const PieceUpload = z.discriminatedUnion('kind', [
  Upload.extend({ kind: z.literal('course'), document: CourseDocument }),
  Upload.extend({ kind: z.literal('note'), document: ImportedNote }),
  Upload.extend({ kind: z.literal('quiz'), document: QuizDocument }),
  Upload.extend({ kind: z.literal('deck'), document: DeckDocument }),
  Upload.extend({ kind: z.literal('gymkana'), document: DeckDocument }),
  Upload.extend({
    kind: z.literal('card_design'),
    document: CardDesignDocument,
    /** It comes from some of the decks: it only adds what the site does not have. */
    partial: z.literal(true).optional(),
  }),
  Upload.extend({ kind: z.literal('curriculum'), document: CurriculumDocument }),
]);
export const PIECE_KINDS = [
  'note',
  'deck',
  'gymkana',
  'quiz',
  'course',
  'card_design',
  'curriculum',
] as const;
export const PieceKind = z.enum(PIECE_KINDS);
export type PieceKind = z.infer<typeof PieceKind>;
export type PieceUpload = z.infer<typeof PieceUpload>;

export const pieceId = (p: { kind: string; document: { id: string } }) =>
  `${p.kind}:${p.document.id}`;

/** Each course with its assessments, as one piece. */
export function courseDocuments(
  bundle: Pick<ContentBundle, 'semesters' | 'courses' | 'assessments'>,
): CourseDocument[] {
  const names = new Map(bundle.semesters.map((s) => [s.number, s.name]));
  return bundle.courses.map((c) => ({
    ...c,
    semesterName: names.get(c.semester) ?? `${String(c.semester)}° Semestre`,
    assessments: bundle.assessments.filter((a) => a.courseId === c.id),
  }));
}

export const VersionStatus = z.enum(['preparing', 'ready', 'needs_answer', 'failed']);
export type VersionStatus = z.infer<typeof VersionStatus>;

export const VersionSummary = z.object({
  /** What is not a section, a question or a card changed too. */
  whole: z.boolean(),
  added: z.number(),
  changed: z.number(),
  removed: z.number(),
  /** The questions whose old answers stop counting. */
  answers: z.number(),
});
export type VersionSummary = z.infer<typeof VersionSummary>;

const VersionWarning = z.object({ kind: z.literal('withdrawn_image'), image: z.string() });

export const AddedVersion = z.object({
  item: z.string(),
  version: z.number(),
  /** False: the newest version was already this one. */
  created: z.boolean(),
  status: VersionStatus,
  summary: VersionSummary.nullable(),
  warnings: z.array(VersionWarning),
});
export type AddedVersion = z.infer<typeof AddedVersion>;

/** «¿Es la misma tarjeta?» of a note (`key` is its guid) that looks like one the deck had. */
export const CardAnswer = z.object({
  key: z.string().min(1).max(64),
  answer: z.enum(['same', 'other']),
});
export type CardAnswer = z.infer<typeof CardAnswer>;

const Version = z.number().int().min(1).nullable();

export const PublicationRequest = z
  .object({
    /** `from` is what the page showed as live; `to` null withdraws. */
    items: z
      .array(z.object({ id: z.string().min(1).max(300), from: Version, to: Version }))
      .min(1)
      .max(500),
    reason: z.string().trim().min(1).max(500).optional(),
    /** Tells the students, half an hour later. */
    news: AnnouncementDraft.pick({ title: true, body: true }).optional(),
  })
  .refine((p) => new Set(p.items.map((i) => i.id)).size === p.items.length, 'pieza repetida')
  .refine((p) => !!p.reason || p.items.every((i) => i.to !== null), 'retirar necesita un motivo');
export type PublicationRequest = z.infer<typeof PublicationRequest>;

/** Why a publication is refused, always whole, naming one piece. */
export const REFUSALS = [
  'changed_since',
  'not_ready',
  'withdrawn_image',
  'goes_with',
  'needs_course',
  'needs_design',
  'has_material',
  'address_taken',
  'unsupported_kind',
] as const;
export type PublicationRefusal = (typeof REFUSALS)[number];

export const PublicationAnswer = z.object({ publication: z.number() });
export type PublicationAnswer = z.infer<typeof PublicationAnswer>;

const time = z.iso.datetime({ offset: true });
const Place = {
  kind: PieceKind,
  title: z.string(),
  courseId: z.string().nullable(),
  assessmentId: z.string().nullable(),
};
const Withdrawal = { withdrawnAt: time.nullable(), withdrawnReason: z.string().nullable() };

const NoteBeside = z.object({ code: z.string().nullable(), front: z.string(), back: z.string() });

export const WaitingPiece = z.object({
  id: z.string(),
  ...Place,
  ...Withdrawal,
  /** What the students have; null: nothing. */
  live: z.number().nullable(),
  version: z.number(),
  status: VersionStatus,
  error: z.string().nullable(),
  summary: VersionSummary.nullable(),
  warnings: z.array(VersionWarning),
  uploadedBy: z.string(),
  uploadedAt: time,
  questions: z.array(z.object({ key: z.string(), before: NoteBeside, after: NoteBeside })),
});
export type WaitingPiece = z.infer<typeof WaitingPiece>;
export const WaitingPieces = z.object({ pieces: z.array(WaitingPiece) });
export type WaitingPieces = z.infer<typeof WaitingPieces>;

const PublicationAction = z.enum(['publish', 'restore', 'withdraw']);

export const PieceEvent = z.object({
  at: time,
  action: PublicationAction.or(z.literal('upload')),
  item: z.string(),
  ...Place,
  version: z.number(),
  from: z.number().nullable(),
  by: z.string(),
  reason: z.string().nullable(),
  /** The pieces published at once share it. */
  publication: z.number().nullable(),
  summary: VersionSummary.nullable(),
});
export type PieceEvent = z.infer<typeof PieceEvent>;
export const PieceHistory = z.object({
  events: z.array(PieceEvent),
  /** The `before` of the next page. */
  next: z.string().nullable(),
});
export type PieceHistory = z.infer<typeof PieceHistory>;

export const PieceHistoryQuery = z.object({
  kind: PieceKind.optional(),
  course: z.string().min(1).max(100).optional(),
  from: z.iso.date().optional(),
  until: z.iso.date().optional(),
  q: z.string().trim().min(1).max(100).optional(),
  before: z
    .string()
    .regex(/^\d{4}-\d\d-\d\dT[\d:.]+Z \S{1,320}$/)
    .optional(),
});
export type PieceHistoryQuery = z.infer<typeof PieceHistoryQuery>;

export const PieceVersion = z.object({
  version: z.number(),
  /** What the students had when it was prepared: its changes are told from there. */
  base: z.number().nullable(),
  status: VersionStatus,
  error: z.string().nullable(),
  summary: VersionSummary.nullable(),
  warnings: z.array(VersionWarning),
  uploadedBy: z.string(),
  uploadedAt: time,
  published: z.array(
    z.object({
      at: time,
      by: z.string(),
      action: PublicationAction,
      reason: z.string().nullable(),
    }),
  ),
});
export type PieceVersion = z.infer<typeof PieceVersion>;
export const PieceDetail = z.object({
  id: z.string(),
  ...Place,
  ...Withdrawal,
  live: z.number().nullable(),
  versions: z.array(PieceVersion),
});
export type PieceDetail = z.infer<typeof PieceDetail>;

/** A card has its two sides (`front`, `back`); a section, its `title` and `text`; the rest, what was uploaded. */
const Shown = z.record(z.string(), z.unknown());
export const PieceChange = z.object({
  key: z.string(),
  code: z.string().nullable(),
  change: z.enum(['added', 'changed', 'removed']),
  before: Shown.nullable(),
  after: Shown.nullable(),
});
export type PieceChange = z.infer<typeof PieceChange>;
export const PieceChanges = z.object({
  changes: z.array(PieceChange),
  next: z.number().nullable(),
});
export type PieceChanges = z.infer<typeof PieceChanges>;

export const PieceEntry = z.object({
  key: z.string(),
  code: z.string().nullable(),
  text: z.string(),
  history: z.array(
    z.object({ version: z.number(), at: time, change: z.enum(['added', 'changed', 'removed']) }),
  ),
});
export type PieceEntry = z.infer<typeof PieceEntry>;
export const PieceEntries = z.object({ entries: z.array(PieceEntry) });
export type PieceEntries = z.infer<typeof PieceEntries>;

export const PieceVersionParams = z.object({
  id: z.string().min(1).max(300),
  version: z.string().regex(/^\d{1,6}$/),
});
export const PieceChangesQuery = z.object({
  after: z
    .string()
    .regex(/^\d{1,9}$/)
    .optional(),
});
export const PieceEntriesQuery = z.object({ q: z.string().trim().min(2).max(100) });
export const AnsweredVersion = z.object({ status: VersionStatus });
export type AnsweredVersion = z.infer<typeof AnsweredVersion>;
