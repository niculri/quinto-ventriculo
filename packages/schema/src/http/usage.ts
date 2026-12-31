// Zod schemas of the admin panel's usage figures: totals over students, never a row per student, from the users'
// database plus the opens the API counts (without who or what was searched).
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

import {
  FRICTION_KINDS,
  FUNNEL_STEPS,
  RouteTemplate,
  TRACKED_CLICKS,
  UsageSignals,
} from './usageSignals';
export { UsageSignals };
export type { FrictionKind, FunnelStep, TrackedClick } from './usageSignals';

export const UsageOpenRequest = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('note'), id: Slug.max(120) }).strict(),
  z.object({ kind: z.literal('deck'), id: DeckId }).strict(),
  z.object({ kind: z.literal('quiz'), id: Slug.max(120) }).strict(),
  z.object({ kind: z.literal('search'), from: z.enum(SEARCH_CONTEXTS) }).strict(),
  z.object({ kind: z.literal('click'), action: z.enum(TRACKED_CLICKS) }).strict(),
  z.object({ kind: z.literal('funnel'), step: z.enum(FUNNEL_STEPS) }).strict(),
  z
    .object({ kind: z.literal('friction'), issue: z.enum(FRICTION_KINDS), page: RouteTemplate })
    .strict(),
]);
export type UsageOpenRequest = z.infer<typeof UsageOpenRequest>;
export const UsageOpenAck = z.object({ ok: z.literal(true) });

export type UsageOpenAck = z.infer<typeof UsageOpenAck>;

const Day = z.iso.date();

/** What happened on one site day, over everyone: what the panel charts besides `ActivityDay`. */
export const DailyFigures = z.object({
  day: Day,
  /** Accounts made that day. */
  accounts: z.number().int().nonnegative(),
  /** Students who answered a card or a question. */
  studying: z.number().int().nonnegative(),
  cards: z.number().int().nonnegative(),
  newCards: z.number().int().nonnegative(),
  quizAnswers: z.number().int().nonnegative(),
  roundsStarted: z.number().int().nonnegative(),
  roundsFinished: z.number().int().nonnegative(),
  plates: z.number().int().nonnegative(),
  atlasSearches: z.number().int().nonnegative(),
  reports: z.number().int().nonnegative(),
  notes: z.number().int().nonnegative(),
  decks: z.number().int().nonnegative(),
  quizzes: z.number().int().nonnegative(),
  searches: z.number().int().nonnegative(),
  errors: z.number().int().nonnegative(),
});
export type DailyFigures = z.infer<typeof DailyFigures>;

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
  signals: UsageSignals.optional(),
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

const Count = z.number().int().nonnegative();

/** One site day (Santiago, 4:00 to 4:00): active students that day and in the 7 and 30 days up to it. */
export const ActivityDay = z.object({
  day: Day,
  dau: Count,
  wau: Count,
  mau: Count,
  /** Students whose first activity ever was that day. */
  newStudents: Count,
  pageViews: Count,
  studyMinutes: Count,
  readingMinutes: Count,
  /** Every event recorded that day: page views, sessions, atlas searches and plates, Anki answers. */
  events: Count,
});
export type ActivityDay = z.infer<typeof ActivityDay>;

export const ACTIVITY_DEVICES = ['phone', 'tablet', 'computer'] as const;
export const ACTIVITY_SECTIONS = [
  'home',
  'career',
  'course',
  'notes',
  'anki',
  'tests',
  'atlas',
  'search',
  'news',
  'settings',
  'other',
] as const;
export type ActivitySection = (typeof ACTIVITY_SECTIONS)[number];

/**
 * What the students did, from activity_events and the Anki answers: totals over students, never who. The days go back
 * `ACTIVITY_DAYS`, oldest first; the rest is over the last 30 days unless it says otherwise.
 */
export const UsageActivity = z.object({
  days: z.array(ActivityDay),
  /** The last 12 calendar months, oldest first: distinct active students and new ones in each. */
  months: z.array(z.object({ month: Day, mau: Count, newStudents: Count })),
  /**
   * Weekly cohorts (a week starts on Monday) of the students first active in it, the last 8, oldest first; `weeks[k]`
   * is how many of them were active again k + 1 weeks later (only the weeks already past).
   */
  retention: z.array(z.object({ week: Day, students: Count, weeks: z.array(Count).max(8) })),
  devices: z.array(
    z.object({ device: z.enum(ACTIVITY_DEVICES), students: Count, pageViews: Count }),
  ),
  /** Page views by weekday (0 = Monday) and hour (0–23, site time). */
  hours: z.array(z.array(Count).length(24)).length(7),
  sections: z.array(
    z.object({ section: z.enum(ACTIVITY_SECTIONS), pageViews: Count, students: Count }),
  ),
  /** Page views of each course's pages (its slug, from the path). */
  courses: z.array(z.object({ courseSlug: z.string(), pageViews: Count, students: Count })),
  sessions: z.object({
    study: z.object({ sessions: Count, minutes: Count, cards: Count, students: Count }),
    reading: z.object({ sessions: Count, minutes: Count, students: Count }),
  }),
  /** Students with at least one event in the period, by how many distinct days they came. */
  frequency: z.array(z.object({ days: z.number().int().positive(), students: Count })),
});
export type UsageActivity = z.infer<typeof UsageActivity>;

/** How many site days `UsageActivity.days` covers, today included. */
export const ACTIVITY_DAYS = 365;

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
  /** Null when admin_activity_report() could not be read (a database without it, or its query failed). */
  activity: UsageActivity.nullable(),
  opensStatus: z.enum(['ok', 'not_configured', 'unavailable']),
  /** The last `ACTIVITY_DAYS`, oldest first; null when they could not be read. */
  daily: z.array(DailyFigures).nullable(),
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

/** `UsageActivity` as admin_activity_report() gives it, in snake_case. */
export const AdminActivityRow = z.object({
  days: z.array(
    z.object({
      day: z.iso.date(),
      dau: Count,
      wau: Count,
      mau: Count,
      new_students: Count,
      page_views: Count,
      study_minutes: Count,
      reading_minutes: Count,
      events: Count,
    }),
  ),
  months: z.array(z.object({ month: z.iso.date(), mau: Count, new_students: Count })),
  retention: z.array(
    z.object({ week: z.iso.date(), students: Count, weeks: z.array(Count).max(8) }),
  ),
  devices: z.array(
    z.object({ device: z.enum(ACTIVITY_DEVICES), students: Count, page_views: Count }),
  ),
  hours: z.array(z.array(Count).length(24)).length(7),
  sections: z.array(
    z.object({ section: z.enum(ACTIVITY_SECTIONS), page_views: Count, students: Count }),
  ),
  courses: z.array(z.object({ course_slug: z.string(), page_views: Count, students: Count })),
  sessions: z.object({
    study: z.object({ sessions: Count, minutes: Count, cards: Count, students: Count }),
    reading: z.object({ sessions: Count, minutes: Count, students: Count }),
  }),
  frequency: z.array(z.object({ days: z.number().int().positive(), students: Count })),
});
export type AdminActivityRow = z.infer<typeof AdminActivityRow>;

/** What admin_usage_snapshot() and admin_refresh_usage() give: the three functions' figures as they were computed. */
export const AdminUsageSnapshotRow = z.object({
  computed_at: z.iso.datetime({ offset: true }),
  groups_hash: z.string().min(1).max(128),
  usage: z.unknown(),
  atlas: z.unknown(),
  activity: z.unknown(),
});
export type AdminUsageSnapshotRow = z.infer<typeof AdminUsageSnapshotRow>;

/** The opens and the days' figures of «Uso», as the scheduled task keeps them between visits. */
export const UsageCloudflareFigures = z.object({
  computedAt: z.iso.datetime(),
  opens: z.discriminatedUnion('status', [
    z.object({
      status: z.literal('ok'),
      counts: z.object({
        hourly: z.array(
          z.object({
            hour: z.string(),
            kind: z.enum(USAGE_EVENT_KINDS),
            count: z.number().int().nonnegative(),
          }),
        ),
        items: z.array(
          z.object({
            kind: z.enum(['note', 'deck', 'quiz']),
            path: z.string(),
            count: z.number().int().nonnegative(),
          }),
        ),
        searches: z.array(z.object({ context: z.string(), count: z.number().int().nonnegative() })),
        signals: UsageSignals.optional(),
      }),
    }),
    z.object({ status: z.enum(['not_configured', 'unavailable']) }),
  ]),
  /** Without them in the figures kept before 27-12-2026. */
  daily: z.array(DailyFigures).nullable().default(null),
});
export type UsageCloudflareFigures = z.infer<typeof UsageCloudflareFigures>;
