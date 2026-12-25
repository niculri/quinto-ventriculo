// «Publicaciones» piece by piece: what the importer uploads as the next version of an article, a test or a course, and
// what the panel publishes, restores or withdraws.
import { z } from 'zod';
import { Assessment, Course, Semester } from '../content/content';
import { ImportedNote } from '../importer/bundle';
import type { ContentBundle } from '../importer/bundle';
import { ImportedQuiz } from '../quiz/quizzes';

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

const Upload = z.object({
  schemaVersion: z.number().int().min(1),
  media: z.array(z.string().max(300)).max(5000).default([]),
  by: z.string().trim().min(1).max(200),
});

export const PieceUpload = z.discriminatedUnion('kind', [
  Upload.extend({ kind: z.literal('course'), document: CourseDocument }),
  Upload.extend({ kind: z.literal('note'), document: ImportedNote }),
  Upload.extend({ kind: z.literal('quiz'), document: QuizDocument }),
]);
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

export const AddedVersion = z.object({
  item: z.string(),
  version: z.number(),
  /** False: the newest version was already this one. */
  created: z.boolean(),
  status: z.enum(['preparing', 'ready', 'needs_answer', 'failed']),
  summary: z
    .object({
      /** What is not a section or a question changed too. */
      whole: z.boolean(),
      added: z.number(),
      changed: z.number(),
      removed: z.number(),
      /** The questions whose old answers stop counting. */
      answers: z.number(),
    })
    .nullable(),
  warnings: z.array(z.object({ kind: z.literal('withdrawn_image'), image: z.string() })),
});
export type AddedVersion = z.infer<typeof AddedVersion>;

const Version = z.number().int().min(1).nullable();

export const PublicationRequest = z
  .object({
    /** `from` is what the page showed as live; `to` null withdraws. */
    items: z
      .array(z.object({ id: z.string().min(1).max(300), from: Version, to: Version }))
      .min(1)
      .max(500),
    reason: z.string().trim().min(1).max(500).optional(),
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
  'has_material',
  'address_taken',
  'unsupported_kind',
] as const;
export type PublicationRefusal = (typeof REFUSALS)[number];

export const PublicationAnswer = z.object({ publication: z.number() });
export type PublicationAnswer = z.infer<typeof PublicationAnswer>;
