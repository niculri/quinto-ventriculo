// The study adapter's counts: progress per deck, the decks studied, the time per card, the days of study, what is due
// on the home page and the statistics of the student's cards.
import type { Database } from '@qv/db-types/users';
import { DeckProgress, DeckProgressFacets, STUDY_RPC } from '@qv/schema/user';
import type { ByPriority } from '@qv/schema/user';
import { fromDatabase } from '../../../../shared/lib/json';
import { dayNumber } from '@qv/study';
import type { CardStatsData } from '@qv/study';
import { homeFacets, progressFacets } from './facetFigures';
import type { HomeCounts } from './model';
import type { StudyRepository } from './port';
import { listOf } from './remoteContext';
import type { StudyContext } from './remoteContext';

type Functions = Database['public']['Functions'];

const PriorityList = DeckProgress.shape.seenByPriority.unwrap();

type HomeRaw = ReturnType<typeof STUDY_RPC.home_counts.returns.parse>;
interface Figures {
  seen: number;
  hiddenNew: number;
  suspended: number;
  recall: number;
}
const NONE: Figures = { seen: 0, hiddenNew: 0, suspended: 0, recall: 0 };

/** Each deck's figures of priority 2 and 3; those of 1 are the rest. */
function priorityFigures(raw: HomeRaw) {
  if (!raw.priorities) return null;
  const out = new Map<string, Record<2 | 3, Figures>>();
  for (const [deckId, p, seen, hiddenNew, suspended, recall] of raw.priorities) {
    const deck = out.get(deckId) ?? { 2: NONE, 3: NONE };
    deck[p] = { seen, hiddenNew, suspended, recall };
    out.set(deckId, deck);
  }
  return out;
}

function byPriority(total: Figures, of: Record<2 | 3, Figures> | undefined) {
  const [p2, p3] = of ? [of[2], of[3]] : [NONE, NONE];
  const split = (k: keyof Figures): ByPriority => [total[k] - p2[k] - p3[k], p2[k], p3[k]];
  return {
    seen: split('seen'),
    hiddenNew: split('hiddenNew'),
    suspended: split('suspended'),
    recall: split('recall'),
  };
}

function homeCountsFromJson(data: Functions['home_counts']['Returns'] | null): HomeCounts {
  const raw = fromDatabase('home_counts', STUDY_RPC.home_counts.returns, data ?? {});
  const priorities = priorityFigures(raw);
  const facets = homeFacets(raw.facets ?? []);
  return {
    truncated: !!raw.truncated,
    decks: (raw.decks ?? []).map(([deckId, seen, hiddenNew, touched, suspended, recall, due]) => ({
      deckId,
      seen,
      hiddenNew,
      touched,
      suspended,
      recall,
      due: listOf(due).map(([noteGuid, ord, queue, at]) => ({ noteGuid, ord, queue, due: at })),
      ...(priorities
        ? { byPriority: byPriority({ seen, hiddenNew, suspended, recall }, priorities.get(deckId)) }
        : {}),
      ...(facets.has(deckId) ? { byFacet: facets.get(deckId) } : {}),
    })),
  };
}

function cardStatsFromJson(data: Functions['my_card_stats']['Returns'] | null): CardStatsData {
  const raw = fromDatabase('my_card_stats', STUDY_RPC.my_card_stats.returns, data);
  const [learning, relearning, young, mature, suspended, buried] = raw.cards;
  const [answers, ms, days] = raw.total;
  return {
    today: dayNumber(raw.today),
    cards: { learning, relearning, young, mature, suspended, buried },
    days: raw.days.map(([day, n, newCards, learn, time, yp, yf, mp, mf]) => ({
      day: dayNumber(day),
      answers: n,
      newCards,
      learning: learn,
      ms: time,
      youngPassed: yp,
      youngFailed: yf,
      maturePassed: mp,
      matureFailed: mf,
    })),
    due: raw.due.map(([day, cards]) => ({ day: dayNumber(day), cards })),
    overdue: raw.overdue,
    hardest: raw.hardest.map(([noteGuid, ord, deckId, lapses, reps]) => ({
      noteGuid,
      ord,
      deckId,
      lapses,
      reps,
    })),
    total: { answers, ms, days },
  };
}

/** A deck without regions or sources has none. */
function facetsOf(r: object) {
  if (!('by_facet' in r)) return {};
  const rows = fromDatabase('deck_progress', DeckProgressFacets, r.by_facet);
  return rows ? { byFacet: progressFacets(rows) } : {};
}

type ProgressReads = Pick<
  StudyRepository,
  'deckProgress' | 'answeredDecks' | 'medianAnswerMs' | 'heatmap' | 'homeCounts' | 'cardStats'
>;

export function progressReads(ctx: StudyContext): ProgressReads {
  const { client } = ctx;
  return {
    async deckProgress(dayStart) {
      const reply = await client.call('deck_progress', { day_start: dayStart.toISOString() });
      if (reply.error) ctx.fail('leer tu avance', reply);
      return reply.data.map((r) => ({
        deckId: r.deck_id,
        seen: r.seen,
        newSuspended: r.new_suspended,
        overdue: r.overdue,
        newToday: r.new_today,
        newYesterday: r.new_yesterday,
        seenByPriority: fromDatabase('deck_progress', PriorityList, r.seen_by_priority),
        newSuspendedByPriority: fromDatabase(
          'deck_progress',
          PriorityList,
          r.new_suspended_by_priority,
        ),
        ...facetsOf(r),
      }));
    },
    async answeredDecks() {
      const reply = await client.call('answered_decks');
      if (reply.error) ctx.fail('leer tus mazos estudiados', reply);
      return reply.data.map((r) => r.deck_id);
    },
    async medianAnswerMs() {
      const r = await client.call('median_answer_ms');
      if (r.error) ctx.fail('leer tu tiempo por tarjeta', r);
      // (null without answers, which the generated type leaves out)
      return r.data;
    },
    async heatmap(deckIds, quizIds = null) {
      const r = await client.call('study_heatmap', {
        ...(deckIds === null ? {} : { p_deck_ids: deckIds }),
        ...(quizIds === null ? {} : { p_quiz_ids: quizIds }),
      });
      if (r.error) ctx.fail('leer tus días de estudio', r);
      const raw = fromDatabase('study_heatmap', STUDY_RPC.study_heatmap.returns, r.data);
      return {
        days: (raw.days ?? []).map(([day, deckId, answers, practice]) => ({
          day: dayNumber(day),
          deckId,
          answers,
          practice,
        })),
        due: (raw.due ?? []).map(([day, cards]) => ({ day: dayNumber(day), cards })),
        tests: (raw.tests ?? []).map(([day, quizId, answers]) => ({
          day: dayNumber(day),
          quizId,
          answers,
        })),
      };
    },
    async cardStats(deckIds) {
      const r = await client.call('my_card_stats', deckIds === null ? {} : { p_deck_ids: deckIds });
      if (r.error) ctx.fail('leer tus estadísticas', r);
      return cardStatsFromJson(r.data);
    },
    async homeCounts(deckIds, until, decay) {
      if (!deckIds.length) return { decks: [], truncated: false };
      const r = await client.call('home_counts', {
        p_deck_ids: deckIds,
        p_until: until.toISOString(),
        p_decay: decay,
      });
      if (r.error) ctx.fail('leer tu avance', r);
      return homeCountsFromJson(r.data);
    },
  };
}
