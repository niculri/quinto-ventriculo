// Zod schemas of the admin panel's usage figures: totals over students, never a row per student, from the users'
// database plus the opens the Worker counts in Workers Analytics Engine (without who or what was searched).
import { z } from 'zod';
import { Slug } from '../content/content';
import { DeckId } from '../anki/flashcards';

/**
 * A figure of 1 to 4 students as an admin_usage() older than migration 20261128000000 still sends it; the Worker and
 * the panel take it until that migration is applied everywhere.
 */
export const FEW = '<5' as const;

export const UsageCount = z.union([z.number().int().nonnegative(), z.literal(FEW)]);
export type UsageCount = z.infer<typeof UsageCount>;

export const UsageFigures = z.object({
  activeStudents: UsageCount,
  newStudents: UsageCount,
  ankiAnswers: UsageCount,
  newCards: UsageCount,
  roundsStarted: UsageCount,
  roundsFinished: UsageCount,
});
export type UsageFigures = z.infer<typeof UsageFigures>;

export const UsageOpenFigures = z.object({
  notes: UsageCount,
  decks: UsageCount,
  quizzes: UsageCount,
  searches: UsageCount,
});
export type UsageOpenFigures = z.infer<typeof UsageOpenFigures>;

export const USAGE_EVENT_KINDS = ['note', 'deck', 'quiz', 'search'] as const;
export type UsageEventKind = (typeof USAGE_EVENT_KINDS)[number];

export const SEARCH_CONTEXTS = [
  'home',
  'course',
  'note',
  'deck',
  'quiz',
  'search',
  'other',
] as const;
export type SearchContext = (typeof SEARCH_CONTEXTS)[number];

export const UsageOpenRequest = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('note'), id: Slug.max(120) }).strict(),
  z.object({ kind: z.literal('deck'), id: DeckId }).strict(),
  z.object({ kind: z.literal('quiz'), id: Slug.max(120) }).strict(),
  z.object({ kind: z.literal('search'), from: z.enum(SEARCH_CONTEXTS) }).strict(),
]);
export type UsageOpenRequest = z.infer<typeof UsageOpenRequest>;
export const UsageOpenAck = z.object({ ok: z.literal(true) });

export type UsageOpenAck = z.infer<typeof UsageOpenAck>;

const Day = z.iso.date();

/** What Workers Paid includes in a month over the whole Cloudflare account; past it, each million is billed. */
export const WORKER_MONTHLY_REQUESTS = 10_000_000;
/** How many days back «Pedidos al Worker» goes, today included: about one billing month. */
export const WORKER_REQUEST_DAYS = 30;

/** The Worker's requests of one UTC day (Cloudflare's day, not the site's day). */
export const WorkerRequestDay = z.object({ day: Day, requests: z.number().int().nonnegative() });
export type WorkerRequestDay = z.infer<typeof WorkerRequestDay>;

const PeriodTotals = <T extends z.ZodType>(f: T) => z.object({ today: f, last7: f, last30: f });

const GroupFigures = z.object({
  students: z.number().int().positive(),
  ankiAnswers: UsageCount,
  newCards: UsageCount,
  roundsStarted: UsageCount,
  roundsFinished: UsageCount,
});

export const UsageOpens = z.object({
  totals: PeriodTotals(UsageOpenFigures),
  days: z.array(UsageOpenFigures.extend({ day: Day })),
  top: z.array(
    z.object({
      kind: z.enum(['note', 'deck', 'quiz']),
      id: z.string(),
      opens: z.number().int().positive(),
    }),
  ),
  searches: z.array(z.object({ context: z.enum(SEARCH_CONTEXTS), count: UsageCount })),
});
export type UsageOpens = z.infer<typeof UsageOpens>;

const AtlasFigures = z.object({
  searches: z.number().int().nonnegative(),
  platesOpened: z.number().int().nonnegative(),
  students: z.number().int().nonnegative(),
});

/** The atlas by student, from the events each student's browser sends (not the anonymous opens). */
export const AtlasUsage = z.object({ last7: AtlasFigures, last30: AtlasFigures });
export type AtlasUsage = z.infer<typeof AtlasUsage>;

export const UsageReport = z.object({
  generatedAt: z.iso.datetime({ offset: true }),
  /** In Santiago, from 4:00 to 4:00, like Anki's day. */
  today: Day,
  timeZone: z.string(),
  totals: PeriodTotals(UsageFigures),
  days: z.array(UsageFigures.extend({ day: Day })),
  weeks: z.array(UsageFigures.extend({ week: Day })),
  decks: z.array(
    z.object({
      deckId: z.string(),
      students: z.number().int().positive(),
      answers: z.number().int().nonnegative(),
      newCards: UsageCount,
    }),
  ),
  quizzes: z.array(
    z.object({
      quizId: z.string(),
      students: z.number().int().positive(),
      roundsStarted: UsageCount,
      roundsFinished: UsageCount,
    }),
  ),
  courses: z.array(GroupFigures.extend({ courseId: z.string() })),
  assessments: z.array(GroupFigures.extend({ assessmentId: z.string(), courseId: z.string() })),
  invited: z.object({ signedIn: UsageCount, never: UsageCount }),
  // `percent` is null with nobody eligible; the parts, only from an older admin_usage() (see FEW).
  activation: z.object({
    eligible: UsageCount,
    activated: UsageCount.nullable(),
    notActivated: UsageCount.nullable(),
    percent: z.number().int().min(0).max(100).nullable(),
  }),
  opens: UsageOpens.nullable(),
  /** Null when admin_atlas_usage() could not be read (a database without it, or its query failed). */
  atlas: AtlasUsage.nullable(),
  opensStatus: z.enum(['ok', 'not_configured', 'unavailable']),
  /** Oldest first; null when they could not be read (no Analytics token, or its query failed). */
  workerRequests: z.array(WorkerRequestDay).nullable(),
});
export type UsageReport = z.infer<typeof UsageReport>;

const AdminUsageFiguresRow = z.object({
  active_students: UsageCount,
  new_students: UsageCount,
  anki_answers: UsageCount,
  new_cards: UsageCount,
  rounds_started: UsageCount,
  rounds_finished: UsageCount,
});
const AdminUsageGroupRow = z.object({
  students: z.number().int(),
  anki_answers: UsageCount,
  new_cards: UsageCount,
  rounds_started: UsageCount,
  rounds_finished: UsageCount,
});
export const AdminUsageRow = z.object({
  generated_at: z.string(),
  today: z.iso.date(),
  time_zone: z.string(),
  totals: z.object({
    today: AdminUsageFiguresRow,
    last_7: AdminUsageFiguresRow,
    last_30: AdminUsageFiguresRow,
  }),
  days: z.array(AdminUsageFiguresRow.extend({ day: z.iso.date() })),
  weeks: z.array(AdminUsageFiguresRow.extend({ week: z.iso.date() })),
  decks: z.array(
    z.object({
      deck_id: z.string(),
      students: z.number().int(),
      answers: z.number().int(),
      new_cards: UsageCount,
    }),
  ),
  quizzes: z.array(
    z.object({
      quiz_id: z.string(),
      students: z.number().int(),
      rounds_started: UsageCount,
      rounds_finished: UsageCount,
    }),
  ),
  courses: z.array(AdminUsageGroupRow.extend({ course_id: z.string() })),
  assessments: z.array(
    AdminUsageGroupRow.extend({ assessment_id: z.string(), course_id: z.string() }),
  ),
  invited: z.object({ signed_in: UsageCount, never: UsageCount }),
  activation: z.object({
    eligible: UsageCount,
    activated: UsageCount.nullable(),
    not_activated: UsageCount.nullable(),
    percent: z.number().int().nullable(),
  }),
});
export type AdminUsageRow = z.infer<typeof AdminUsageRow>;
export type AdminUsageFigures = z.infer<typeof AdminUsageFiguresRow>;
export type AdminUsageGroup = z.infer<typeof AdminUsageGroupRow>;

const AdminAtlasFiguresRow = z.object({
  searches: z.number().int().nonnegative(),
  plates_opened: z.number().int().nonnegative(),
  students: z.number().int().nonnegative(),
});
export const AdminAtlasUsageRow = z.object({
  today: z.iso.date(),
  last_7: AdminAtlasFiguresRow,
  last_30: AdminAtlasFiguresRow,
});
export type AdminAtlasUsageRow = z.infer<typeof AdminAtlasUsageRow>;
