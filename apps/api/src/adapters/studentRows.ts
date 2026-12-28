// Each read and write of a student's rows as data, for the two that carry them out: PostgREST and Postgres itself.
import type { StudentRowsArgs, StudentRowsName } from '@qv/schema/user';

/** `filled` is «not null». */
export type Condition =
  | [column: string, is: 'eq' | 'gt' | 'gte' | 'lt', value: string | number]
  | [column: string, is: 'filled'];

export interface RowsRequest {
  table: string;
  /** What comes back; none, nothing does. */
  columns: string[];
  where: Condition[];
  /** By these columns, `-column` from the last to the first. */
  order: string[];
  limit?: number;
  change?:
    | { kind: 'insert' | 'upsert'; rows: Record<string, unknown>[] }
    | { kind: 'update'; row: Record<string, unknown> }
    | { kind: 'delete' };
}

/** What tells a student's rows apart in the tables that are upserted. */
export const UPSERT_KEY = ['user_id', 'deck_id'];

const PRESET = ['id', 'name', 'replaces', 'config', 'updated_at'];
const DECK_SETTING = ['deck_id', 'preset_id', 'author_preset'];

const read = (
  table: string,
  columns: string[],
  order: string[],
  where: Condition[] = [],
  limit?: number,
): RowsRequest => ({ table, columns, where, order, ...(limit ? { limit } : {}) });

const change = (
  table: string,
  what: NonNullable<RowsRequest['change']>,
  where: Condition[] = [],
  columns: string[] = [],
): RowsRequest => ({ table, columns, where, order: [], change: what });

const CARD = [
  'note_guid,ord,deck_id,phase,interday,remaining_steps,due,interval,stability,difficulty,reps,lapses',
  'last_review,flag,suspended,buried_until,leech,updated_at,retired_at,priority,region,source',
].flatMap((names) => names.split(','));

const PREFERENCES = [
  'time_zone,day_starts_at,learn_ahead_minutes,new_cards_ignore_review_limit,apply_all_parent_limits,full_anki',
  'four_buttons,welcome_seen,semester,show_answer_timer,added_courses,removed_courses,completed_courses',
  'taking_courses,dismissed',
].flatMap((names) => names.split(','));

const CARD_LOG = [
  'action,reviewed_at,rating,queue_before,phase_before,phase_after,interval',
  'stability_after,difficulty_after,duration_ms',
].flatMap((names) => names.split(','));

const ASSESSMENT = [
  'deck_id,new_per_day,exam_date,final_review_days,exam_date_set_at,priorities,regions,sources',
].flatMap((names) => names.split(','));

type Requests = {
  [N in StudentRowsName]: (args: StudentRowsArgs<N>, now: string) => RowsRequest;
};

const REQUESTS: Requests = {
  read_presets: () => read('user_presets', PRESET, ['created_at', 'id']),
  save_preset: ({ id, ...preset }, now) => {
    const row = { ...preset, updated_at: now };
    return id
      ? change('user_presets', { kind: 'update', row }, [['id', 'eq', id]], PRESET)
      : change('user_presets', { kind: 'insert', rows: [row] }, [], PRESET);
  },
  delete_preset: ({ id }) => change('user_presets', { kind: 'delete' }, [['id', 'eq', id]]),
  read_deck_settings: () => read('deck_settings', DECK_SETTING, ['deck_id']),
  save_deck_setting: (setting, now) =>
    change('deck_settings', { kind: 'upsert', rows: [{ ...setting, updated_at: now }] }),
  delete_deck_setting: ({ deck_id }) =>
    change('deck_settings', { kind: 'delete' }, [['deck_id', 'eq', deck_id]]),
  read_deck_activations: () => read('deck_activations', ['deck_id', 'active'], ['deck_id']),
  save_deck_activations: ({ decks }, now) =>
    change('deck_activations', {
      kind: 'upsert',
      rows: decks.map((d) => ({ ...d, updated_at: now })),
    }),
  read_preferences: () => read('study_preferences', PREFERENCES, []),
  read_assessment_settings: () => read('assessment_settings', ASSESSMENT, ['deck_id']),
  save_assessment_setting: (setting, now) =>
    change('assessment_settings', { kind: 'upsert', rows: [{ ...setting, updated_at: now }] }),
  read_cards: () => read('card_states', CARD, ['note_guid', 'ord']),
  read_card_log: ({ note_guid, ord }) =>
    read(
      'review_log',
      CARD_LOG,
      ['id'],
      [
        ['note_guid', 'eq', note_guid],
        ['ord', 'eq', ord],
      ],
    ),
  read_ratings: ({ since, until }) =>
    read(
      'review_log',
      ['note_guid', 'ord', 'deck_id', 'rating', 'reviewed_at'],
      ['id'],
      [
        ['rating', 'filled'],
        ['reviewed_at', 'gte', since],
        ...(until ? [['reviewed_at', 'lt', until] satisfies Condition] : []),
      ],
    ),
  read_answers: ({ since }) =>
    read(
      'review_log',
      ['deck_id', 'queue_before'],
      ['id'],
      [
        ['rating', 'filled'],
        ['reviewed_at', 'gte', since],
      ],
    ),
  read_card_sync: () => read('card_sync', ['synced_to', 'repair_from'], []),
  read_quiz_progress: ({ quiz_id }) =>
    read(
      'quiz_progress',
      ['section_id', 'preferences', 'round', 'updated_at'],
      ['section_id'],
      [['quiz_id', 'eq', quiz_id]],
    ),
  read_open_rounds: ({ limit }) =>
    read(
      'quiz_rounds',
      ['quiz_id', 'section_id', 'answered', 'question_count', 'updated_at'],
      ['-updated_at'],
      [
        ['status', 'eq', 'active'],
        ['answered', 'gt', 0],
      ],
      limit,
    ),
  read_quiz_rounds: ({ quiz_id, section_id, limit }) =>
    read(
      'quiz_rounds',
      'id,origin,question_count,answered,correct,status,started_at,finished_at'.split(','),
      ['-started_at', 'id'],
      [
        ['quiz_id', 'eq', quiz_id],
        ['section_id', 'eq', section_id],
        ['answered', 'gt', 0],
      ],
      limit,
    ),
  read_quiz_answers: ({ quiz_id, section_id, limit }) =>
    read(
      'quiz_answers',
      'round_id,question_id,position,correct,answered_at,question_version,score'.split(','),
      ['-answered_at', 'round_id', 'position'],
      [
        ['quiz_id', 'eq', quiz_id],
        ['section_id', 'eq', section_id],
      ],
      limit,
    ),
  read_news_seen: () => read('news_reads', ['seen_until'], []),
};

export const rowsRequest = <N extends StudentRowsName>(
  name: N,
  args: StudentRowsArgs<N>,
  now = Date.now(),
): RowsRequest => REQUESTS[name](args, new Date(now).toISOString());
