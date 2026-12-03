// An essay question in a round: its score from the criteria the student marks, the answer, and what they write and mark
// before confirming (a draft), which lives only in their browser until the round ends.
import { currentQuestionId, isAnswered } from './round';
import type { EssayDraft, EssayInfo, QuestionInfo, Round, RoundAnswer } from './round';

/** An essay counts as right from this share of its points (the pass mark of a grade 4.0). */
export const ESSAY_PASS = 0.6;

/** What a draft may keep of what was written: far more than any answer to a test question. */
export const DRAFT_MAX_LENGTH = 20_000;

export interface EssayScore {
  /** The criteria marked that the question has, in its order. */
  criteria: string[];
  /** With two decimals, as the users database keeps it. */
  score: number;
  correct: boolean;
}

/** The score of the criteria marked, from the question as it is: an id it does not have counts nothing. */
export function essayScore(essay: EssayInfo, marked: readonly string[]): EssayScore {
  const chosen = new Set(marked);
  const met = essay.criteria.filter((c) => chosen.has(c.id));
  const score = Math.round(met.reduce((t, c) => t + c.points, 0) * 100) / 100;
  return {
    criteria: met.map((c) => c.id),
    score,
    // A thousandth of slack: 0.9 of 1.5 is exactly 60 %, and decimals added up are not exact.
    correct: score >= ESSAY_PASS * essay.points - 0.001,
  };
}

/** The share of an essay's points, from 0 to 100, rounded. */
export const essayPercent = (score: number, points: number) => Math.round((score / points) * 100);

export function answerEssay(
  round: Round,
  question: QuestionInfo,
  marked: readonly string[],
  now: Date = new Date(),
): Round {
  if (round.screen !== 'question' || currentQuestionId(round) !== question.id) {
    throw new Error(`La pregunta en pantalla es ${currentQuestionId(round)}, no ${question.id}.`);
  }
  if (!question.essay) throw new Error('Esta pregunta no es de desarrollo.');
  if (isAnswered(round)) return round;
  const { criteria, score, correct } = essayScore(question.essay, marked);
  const answer: RoundAnswer = {
    position: round.index,
    questionId: question.id,
    chosen: null,
    correct,
    criteria,
    score,
    at: now.toISOString(),
  };
  return { ...round, answers: [...round.answers, answer] };
}

export const EMPTY_DRAFT: EssayDraft = { text: '', revealed: false, criteria: [] };

export function draftOf(round: Round, questionId = currentQuestionId(round)): EssayDraft {
  return round.drafts?.[questionId] ?? EMPTY_DRAFT;
}

/** The draft of the essay on screen, changed; once answered only its text may change (what is marked is the answer). */
export function editDraft(
  round: Round,
  question: QuestionInfo,
  change: Partial<EssayDraft>,
): Round {
  if (round.screen !== 'question' || currentQuestionId(round) !== question.id || !question.essay) {
    return round;
  }
  const before = draftOf(round, question.id);
  const draft: EssayDraft = isAnswered(round)
    ? { ...before, text: change.text ?? before.text }
    : { ...before, ...change };
  return {
    ...round,
    drafts: {
      ...round.drafts,
      [question.id]: { ...draft, text: draft.text.slice(0, DRAFT_MAX_LENGTH) },
    },
  };
}

/** The round as the users database keeps it: without what the student writes. */
export function withoutDrafts(round: Round): Round {
  const { drafts: _drafts, ...rest } = round;
  return rest;
}

function restoreDraft(raw: unknown, essay: EssayInfo): EssayDraft | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const d = raw as Record<string, unknown>;
  const text = typeof d.text === 'string' ? d.text.slice(0, DRAFT_MAX_LENGTH) : '';
  const marked = Array.isArray(d.criteria) ? d.criteria.filter((c) => typeof c === 'string') : [];
  const criteria = essay.criteria.filter((c) => marked.includes(c.id)).map((c) => c.id);
  const revealed = d.revealed === true;
  return text || revealed || criteria.length ? { text, revealed, criteria } : null;
}

/**
 * The drafts kept in the browser for this round, checked against today's questions: those of another round, of a
 * question that left it or is no longer an essay, and the criteria it no longer has, are dropped.
 */
export function restoreDrafts(
  round: Round,
  saved: unknown,
  questions: ReadonlyMap<string, QuestionInfo>,
): Round {
  if (round.finished || typeof saved !== 'object' || saved === null) return round;
  const { roundId, drafts } = saved as { roundId?: unknown; drafts?: unknown };
  if (roundId !== round.id || typeof drafts !== 'object' || drafts === null) return round;
  const out: Record<string, EssayDraft> = {};
  for (const id of round.queue) {
    const essay = questions.get(id)?.essay;
    const draft = essay && restoreDraft((drafts as Record<string, unknown>)[id], essay);
    if (draft) out[id] = draft;
  }
  return Object.keys(out).length ? { ...round, drafts: out } : round;
}

export interface EssayTotals {
  /** Essays answered in the round. */
  count: number;
  score: number;
  points: number;
}

/** The points got and possible in the round's answered essays. */
export function essayTotals(
  round: Round,
  questions: ReadonlyMap<string, QuestionInfo>,
): EssayTotals {
  let count = 0;
  let score = 0;
  let points = 0;
  for (const a of round.answers) {
    const essay = questions.get(a.questionId)?.essay;
    if (!essay || a.score === undefined) continue;
    count += 1;
    score += a.score;
    points += essay.points;
  }
  return { count, score: Math.round(score * 100) / 100, points: Math.round(points * 100) / 100 };
}
