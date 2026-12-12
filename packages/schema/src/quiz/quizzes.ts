// Zod schemas of the practice tests (test → sections or tabs → groups or topics → questions) and their API shapes.
import { z } from 'zod';
import { Slug } from '../content/content';

/** Unique on the site and stable: everybody's progress hangs from it. */
export const QuizId = Slug;

export const QuizSectionId = Slug;

/** Segments a test's own pages take after its slug (its statistics): no section may be called so. */
export const QUIZ_RESERVED_SECTION_IDS = ['stats'] as const;

export const QuizGroupId = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/, 'id de grupo inválido');

/** Unique in its test and stable when its text changes: the progress hangs from it. */
export const QuizQuestionId = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/, 'id de pregunta inválido');

/** The questions that go together («responda las próximas dos preguntas»), consecutive in one group of a section. */
const QuizSetId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/, 'id de conjunto inválido');

/** HTML already converted and safe; the web sanitizes it again before showing it. */
const Html = z.string();

/** A unit of the assessment (a week), as its taxonomy will name it. */
export const QuizUnitId = Slug;

export const QuizUnit = z.object({ id: QuizUnitId, title: z.string().min(1) });
export type QuizUnit = z.infer<typeof QuizUnit>;

export const QUIZ_THEME_TOKENS = ['ac', 'ac-b', 'ac2', 'ac2-b', 'on-ac', 'g1', 'g2', 'g3'] as const;
const ThemeColors = z.record(
  z.enum(QUIZ_THEME_TOKENS),
  z.string().regex(/^#[0-9A-Fa-f]{3,8}$/, 'color inválido'),
);
export const QuizTheme = z.object({ light: ThemeColors, dark: ThemeColors });
export type QuizTheme = z.infer<typeof QuizTheme>;

/** SVGs go inline with the page's colors (`var(--ink)`…), so they follow light and dark. */
export const QuizFigure = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('svg'),
    svg: z.string().startsWith('<svg'),
    displayWidth: z.number().positive().optional(),
    caption: z.string().optional(),
  }),
  z.object({
    kind: z.literal('image'),
    media: z.string(),
    src: z.string().optional(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    alt: z.string(),
    displayWidth: z.number().positive().optional(),
    caption: z.string().optional(),
  }),
]);
export type QuizFigure = z.infer<typeof QuizFigure>;

const QuizTableCell = z.object({
  html: Html,
  header: z.boolean(),
  highlight: z.boolean().optional(),
  empty: z.boolean().optional(),
  colSpan: z.number().int().min(2).optional(),
  rowSpan: z.number().int().min(2).optional(),
});
type QuizTableCell = z.infer<typeof QuizTableCell>;

export const QuizTable = z.object({
  title: Html.optional(),
  rows: z.array(z.array(QuizTableCell)).min(1),
});
export type QuizTable = z.infer<typeof QuizTable>;

const QuestionBase = z.object({
  id: QuizQuestionId,
  context: Html.optional(),
  prompt: Html,
  figures: z.array(QuizFigure).default([]),
  figureBeside: z.boolean().default(false),
  table: QuizTable.optional(),
  explanation: Html.optional(),
  origin: Html.optional(),
  /** What was corrected in the question since its source, shown under its explanation. */
  change: Html.optional(),
  /** The id of its unit (a week): one of its section's `units`. */
  unit: QuizUnitId.optional(),
  /** Its set: a round takes, mixes and filters the set's questions together and in order, each one counted apart. */
  set: QuizSetId.optional(),
  /** Given by the content database as it reads a section; a question never carries them in its document. */
  version: z.number().int().positive().optional(),
  /** The version since which its answer is the same: only answers given to one from it to `version` count. */
  answerVersion: z.number().int().positive().optional(),
});

const ChoiceQuestion = QuestionBase.extend({
  kind: z.literal('choice'),
  options: z.array(Html).min(2).max(6),
  /** From 0, in the original order. */
  correct: z.number().int().nonnegative(),
  optionExplanations: z.array(Html).optional(),
  /** Its alternatives never shuffle (they name each other: «a y c»). */
  fixedOrder: z.boolean().default(false),
})
  .refine((q) => q.correct < q.options.length, 'la correcta no es una de las alternativas')
  .refine(
    (q) => !q.optionExplanations || q.optionExplanations.length === q.options.length,
    'una explicación por alternativa',
  );
type ChoiceQuestion = z.infer<typeof ChoiceQuestion>;

const ShortQuestion = QuestionBase.extend({
  kind: z.literal('short'),
  answer: Html,
});
type ShortQuestion = z.infer<typeof ShortQuestion>;

/** A criterion's id: the student's marks hang from it, so it stays when its text or points change. */
export const ESSAY_CRITERION_ID = /^[a-z0-9-]{1,32}$/;
export const ESSAY_MAX_CRITERIA = 20;

/** Points have at most two decimals, as the users database keeps a score (numeric(6,2)). */
const hundredths = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
const Points = z
  .number()
  .positive()
  .max(9999)
  .refine(hundredths, 'el puntaje lleva como mucho dos decimales');

const EssayCriterion = z.object({
  id: z.string().regex(ESSAY_CRITERION_ID, 'id de criterio inválido'),
  /** «a», «b»: the criteria of one part of the question go together. */
  part: z.string().min(1).max(8).optional(),
  text: Html,
  points: Points,
});
export type EssayCriterion = z.infer<typeof EssayCriterion>;

/** Within a thousandth: the points of the criteria are decimals written by hand. */
export const sumsTo = (criteria: readonly { points: number }[], points: number) =>
  Math.abs(criteria.reduce((t, c) => t + c.points, 0) - points) <= 0.001;

/** A question to write out, corrected with a rubric: the student marks the criteria they met and gets their points. */
const EssayQuestion = QuestionBase.extend({
  kind: z.literal('essay'),
  /** What the question was worth in the test. */
  points: Points,
  criteria: z.array(EssayCriterion).min(1).max(ESSAY_MAX_CRITERIA),
  /** The model answer. */
  answer: Html,
})
  .refine((q) => new Set(q.criteria.map((c) => c.id)).size === q.criteria.length, {
    error: 'hay criterios con el mismo id',
  })
  .refine((q) => sumsTo(q.criteria, q.points), { error: 'los criterios no suman el puntaje' });
export type EssayQuestion = z.infer<typeof EssayQuestion>;

export const QuizQuestion = z.discriminatedUnion('kind', [
  ChoiceQuestion,
  ShortQuestion,
  EssayQuestion,
]);
export type QuizQuestion = z.infer<typeof QuizQuestion>;

export const QuizGroup = z.object({
  id: QuizGroupId,
  name: Html,
  topic: Html.optional(),
  questions: z.array(QuizQuestion).min(1),
});
export type QuizGroup = z.infer<typeof QuizGroup>;

const QuizGroupSummary = z.object({
  id: QuizGroupId,
  name: Html,
  topic: Html.optional(),
  questionCount: z.number().int().positive(),
});
type QuizGroupSummary = z.infer<typeof QuizGroupSummary>;

const QuizListingItem = z.union([Html, z.object({ title: Html, items: z.array(Html) })]);
export const QuizListing = z.object({ title: Html, items: z.array(QuizListingItem) });
export type QuizListing = z.infer<typeof QuizListing>;

export const QuizSectionSummary = z.object({
  id: QuizSectionId,
  name: Html,
  label: Html.optional(),
  description: Html,
  notice: Html.optional(),
  groupsTitle: z.string(),
  listing: QuizListing.optional(),
  /** The units its questions are of, in order: absent when its questions have none. */
  units: z.array(QuizUnit).min(1).optional(),
  questionCount: z.number().int().positive(),
  hasChoices: z.boolean(),
  groups: z.array(QuizGroupSummary).min(1),
});
export type QuizSectionSummary = z.infer<typeof QuizSectionSummary>;

export const QuizSummary = z.object({
  id: QuizId,
  slug: Slug,
  courseId: Slug,
  assessmentId: z.string(),
  title: z.string().min(1),
  position: z.number().int(),
  questionCount: z.number().int().nonnegative(),
  sectionCount: z.number().int().positive(),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type QuizSummary = z.infer<typeof QuizSummary>;

export const QuizDetail = QuizSummary.extend({
  /** Empty unless they say more than the breadcrumbs and the title. */
  kicker: Html,
  heading: Html,
  footer: Html,
  theme: QuizTheme,
  sections: z.array(QuizSectionSummary).min(1),
});
export type QuizDetail = z.infer<typeof QuizDetail>;

export const QuizSectionDetail = z.object({
  quizId: QuizId,
  sectionId: QuizSectionId,
  groups: z.array(QuizGroup).min(1),
});
export type QuizSectionDetail = z.infer<typeof QuizSectionDetail>;

export const QuizIndex = z.object({ quizzes: z.array(QuizSummary) });
export type QuizIndex = z.infer<typeof QuizIndex>;

export const ImportedQuiz = QuizDetail.extend({
  sections: z.array(QuizSectionSummary.extend({ groups: z.array(QuizGroup).min(1) })).min(1),
  hash: z.string(),
  media: z.array(z.string()),
});
export type ImportedQuiz = z.infer<typeof ImportedQuiz>;

export function quizDetail(q: ImportedQuiz): QuizDetail {
  const { hash: _h, media: _m, sections, ...rest } = q;
  return {
    ...rest,
    sections: sections.map((s) => ({
      ...s,
      groups: s.groups.map(({ questions, ...g }) => ({ ...g, questionCount: questions.length })),
    })),
  };
}

export function quizSummary(q: QuizDetail | ImportedQuiz): QuizSummary {
  return {
    id: q.id,
    slug: q.slug,
    courseId: q.courseId,
    assessmentId: q.assessmentId,
    title: q.title,
    position: q.position,
    questionCount: q.questionCount,
    sectionCount: q.sectionCount,
    updatedAt: q.updatedAt,
  };
}
