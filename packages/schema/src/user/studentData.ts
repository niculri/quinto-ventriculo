// What the web asks the users' database through `POST /api/rpc/:name`: the functions a session may call and the reads
// and writes of the student's own rows, each with its contract.
import { z } from 'zod';
import type { RpcArgs, RpcContract, RpcResult } from '../database/contract';
import type { UsersFunction } from './functions';
import { QuizAnswerRow, QuizRoundRow } from './quizProgress';
import { AssessmentSetting, DeckActivation, Priority, UserPreset } from './study';
import { AnswerTodayRow, CardLogRow, CardStateRow, RatedInDeckRow } from './studyRows';

/** Each one checks by itself who calls it: the session, the invitation or the administrator. */
export const STUDENT_FUNCTIONS = [
  'accept_legal',
  'admin_access_report',
  'admin_account_labels',
  'admin_block_emails',
  'admin_deck_impact',
  'admin_invite_emails',
  'admin_move_invites',
  'admin_open_report_count',
  'admin_remove_invites',
  'admin_reopen_reports',
  'admin_report_queue',
  'admin_resolve_reports',
  'admin_set_admin',
  'admin_set_report_block',
  'admin_studied_notes',
  'admin_unblock_emails',
  'answered_decks',
  'bury_cards',
  'card_states_of_decks',
  'deck_progress',
  'export_my_data',
  'first_answers_since',
  'forget_cards',
  'home_counts',
  'is_admin',
  'mark_news_seen',
  'median_answer_ms',
  'my_card_stats',
  'my_reports',
  'quiz_question_status',
  'reconcile_cards',
  'record_activity',
  'record_practice',
  'record_review',
  'report_content',
  'request_account_deletion',
  'resume_account',
  'save_quiz_progress',
  'save_study_preferences',
  'set_card_priorities',
  'set_flag',
  'set_flags',
  'study_heatmap',
  'suspend_cards',
  'unbury_cards',
  'undo_last_review',
  'unsuspend_cards',
] as const satisfies readonly UsersFunction[];
export type StudentFunction = (typeof STUDENT_FUNCTIONS)[number];

const Moment = z.iso.datetime({ offset: true });
const Limit = z.number().int().min(1).max(1000);
const Nothing = z.object({});
const Saved = z.null();

const PresetRow = z.object({
  id: z.string(),
  name: z.string(),
  replaces: z.string().nullable(),
  config: UserPreset.shape.config,
  updated_at: z.string(),
});

const PreferencesRow = z.object({
  time_zone: z.string(),
  day_starts_at: z.number(),
  learn_ahead_minutes: z.number(),
  new_cards_ignore_review_limit: z.boolean(),
  apply_all_parent_limits: z.boolean(),
  full_anki: z.boolean(),
  four_buttons: z.boolean(),
  welcome_seen: z.boolean(),
  semester: z.number().nullable(),
  show_answer_timer: z.boolean(),
  added_courses: z.array(z.string()),
  removed_courses: z.array(z.string()),
  completed_courses: z.array(z.string()),
  taking_courses: z.array(z.string()).nullable(),
  dismissed: z.array(z.string()),
});

const DeckSettingRow = z.object({
  deck_id: z.string(),
  preset_id: z.string().nullable(),
  author_preset: z.string().nullable(),
});

const AssessmentSettingRow = z.object({
  deck_id: z.string(),
  new_per_day: z.number().nullable(),
  exam_date: z.string().nullable(),
  final_review_days: z.number(),
  exam_date_set_at: z.string().nullable(),
  priorities: z.array(Priority).nullable(),
  regions: AssessmentSetting.shape.regions.unwrap().nullable(),
  sources: AssessmentSetting.shape.sources.unwrap().nullable(),
});

const QuizProgressRow = z.object({
  section_id: z.string(),
  preferences: z.unknown(),
  round: z.unknown(),
  updated_at: z.string(),
});

const OpenRoundRow = z.object({
  quiz_id: z.string(),
  section_id: z.string(),
  answered: z.number(),
  question_count: z.number(),
  updated_at: z.string(),
});

const Section = z.object({ quiz_id: z.string(), section_id: z.string(), limit: Limit });
const contract = <A extends z.ZodType, R extends z.ZodType>(args: A, returns: R) => ({
  args,
  returns,
});

/** The rows a student reads and writes directly: the policies of each table leave only their own. */
export const STUDENT_ROWS = {
  read_presets: contract(Nothing, z.array(PresetRow)),
  /** Without `id`, a new one. */
  save_preset: contract(
    PresetRow.pick({ name: true, replaces: true, config: true }).extend({
      id: z.uuid().optional(),
    }),
    z.array(PresetRow),
  ),
  delete_preset: contract(z.object({ id: z.uuid() }), Saved),
  read_deck_settings: contract(Nothing, z.array(DeckSettingRow)),
  save_deck_setting: contract(DeckSettingRow, Saved),
  delete_deck_setting: contract(z.object({ deck_id: z.string() }), Saved),
  read_deck_activations: contract(
    Nothing,
    z.array(z.object({ deck_id: z.string(), active: DeckActivation.shape.active })),
  ),
  save_deck_activations: contract(
    z.object({ decks: z.array(z.object({ deck_id: z.string(), active: z.boolean() })) }),
    Saved,
  ),
  read_preferences: contract(Nothing, z.array(PreferencesRow)),
  read_assessment_settings: contract(Nothing, z.array(AssessmentSettingRow)),
  /** A list of priorities, regions or sources that does not come stays as it was. */
  save_assessment_setting: contract(
    AssessmentSettingRow.partial({ priorities: true, regions: true, sources: true }),
    Saved,
  ),
  read_cards: contract(Nothing, z.array(CardStateRow)),
  read_card_log: contract(
    z.object({ note_guid: z.string(), ord: z.number().int() }),
    z.array(CardLogRow),
  ),
  read_ratings: contract(
    z.object({ since: Moment, until: Moment.optional() }),
    z.array(RatedInDeckRow),
  ),
  read_answers: contract(z.object({ since: Moment }), z.array(AnswerTodayRow)),
  read_card_sync: contract(
    Nothing,
    z.array(z.object({ synced_to: z.number(), repair_from: z.number().nullable() })),
  ),
  read_quiz_progress: contract(z.object({ quiz_id: z.string() }), z.array(QuizProgressRow)),
  read_open_rounds: contract(z.object({ limit: Limit }), z.array(OpenRoundRow)),
  read_quiz_rounds: contract(Section, z.array(QuizRoundRow)),
  read_quiz_answers: contract(Section, z.array(QuizAnswerRow)),
  read_news_seen: contract(Nothing, z.array(z.object({ seen_until: z.string() }))),
} satisfies Record<string, RpcContract>;

type Rows = typeof STUDENT_ROWS;
export type StudentRowsName = keyof Rows;
export type StudentRowsArgs<N extends StudentRowsName> = RpcArgs<Rows[N]>;
export type StudentRowsResult<N extends StudentRowsName> = RpcResult<Rows[N]>;

export const isStudentFunction = (name: string): name is StudentFunction =>
  (STUDENT_FUNCTIONS as readonly string[]).includes(name);
export const isStudentRows = (name: string): name is StudentRowsName =>
  Object.hasOwn(STUDENT_ROWS, name);

/** Up to which content change the page has its cards' decks: the database marks what a page behind creates. */
export const CARD_SYNC_HEADER = 'X-Card-Sync';
export const CardSync = z.string().regex(/^\d{1,15}$/);

/** A function's arguments by name; which ones it takes, the database says. */
export const FunctionArgs = z.record(z.string().regex(/^[a-z_][a-z0-9_]{0,62}$/), z.unknown());

/** The database's refusal as the API passes it on, next to its own `error` and `message`. */
export const DatabaseRefusal = z.object({
  message: z.string(),
  code: z.string().nullable().optional(),
  details: z.string().nullable().optional(),
  hint: z.string().nullable().optional(),
});
