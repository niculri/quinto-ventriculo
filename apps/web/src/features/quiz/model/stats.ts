// A test section's statistics: rounds finished, first attempts (all, by group, by week), unseen questions, the ones
// missed most, the essays' mean score and the rounds; only answers to the question as it is today.
import type { QuizSectionDetail, QuizUnit } from '@qv/schema';
import type { PastAnswer, PastRound, QuestionStatus, QuizHistory } from '@qv/schema/user';
import { questionIndex } from './entries';
import type { QuestionEntry } from './entries';
import { countsSince, firstAttempts } from './records';
import { cutOf, emptyTally, hardestOf, tallyBy } from './tallies';
import type { Cut, Limits, Tally } from './tallies';

export interface KeyTally {
  id: string;
  name: string;
  tally: Tally;
}

export interface HardQuestion {
  entry: QuestionEntry;
  answered: number;
  wrong: number;
}

export interface QuizStats {
  finished: number;
  /** The first attempt of each question answered. */
  first: Tally;
  total: number;
  /** The questions never answered, in the order of the test. */
  unseen: string[];
  byGroup: KeyTally[];
  /** Empty if the section has no weeks. */
  byUnit: KeyTally[];
  hardest: HardQuestion[];
  rounds: PastRound[];
  partial: Cut | null;
  /** The mean share of the points got in the essays answered; null without any. */
  essays: { answers: number; percent: number } | null;
}

/** The answers read that count, to a question of today with the answer it has today. */
function countedAnswers(history: QuizHistory, entries: ReadonlyMap<string, QuestionEntry>) {
  const read = new Set(history.rounds.map((r) => r.id));
  return history.answers.filter((a) => {
    const e = entries.get(a.questionId);
    return (
      !!e &&
      read.has(a.roundId) &&
      countsSince(a.questionVersion, e.question.answerVersion ?? 1, e.question.version)
    );
  });
}

function essayAverage(counted: readonly PastAnswer[], entries: ReadonlyMap<string, QuestionEntry>) {
  const shares = counted.flatMap((a) => {
    const q = entries.get(a.questionId)!.question;
    return q.kind === 'essay' && a.score !== undefined ? [Math.min(1, a.score / q.points)] : [];
  });
  if (!shares.length) return null;
  const mean = shares.reduce((t, x) => t + x, 0) / shares.length;
  return { answers: shares.length, percent: Math.round(mean * 100) };
}

function hardestIn(counted: readonly PastAnswer[], entries: ReadonlyMap<string, QuestionEntry>) {
  const order = new Map([...entries.keys()].map((id, i) => [id, String(i).padStart(6, '0')]));
  const tallies = tallyBy(
    counted,
    (a) => a.questionId,
    (a) => a.correct,
  );
  return hardestOf(tallies, (id) => order.get(id)!).map(({ key, ...missed }) => ({
    entry: entries.get(key)!,
    ...missed,
  }));
}

export function quizStats(o: {
  detail: QuizSectionDetail;
  units: readonly QuizUnit[] | undefined;
  statuses: readonly QuestionStatus[];
  history: QuizHistory;
  limits: Limits;
}): QuizStats {
  const entries = questionIndex(o.detail);
  const first = firstAttempts(
    o.statuses,
    [...entries.values()].map((e) => e.question),
  );
  const answered = [...first].map(([id, right]) => ({ entry: entries.get(id)!, right }));
  const right = (x: { right: boolean }) => x.right;
  const groups = tallyBy(answered, (x) => x.entry.group.id, right);
  const units = tallyBy(answered, (x) => x.entry.question.unit ?? null, right);
  const counted = countedAnswers(o.history, entries);
  return {
    finished: o.history.rounds.filter((r) => r.status === 'finished').length,
    first: tallyBy(answered, () => 'all', right).get('all') ?? emptyTally(),
    total: entries.size,
    unseen: [...entries.keys()].filter((id) => !first.has(id)),
    byGroup: o.detail.groups.map((g) => ({
      id: g.id,
      name: g.name,
      tally: groups.get(g.id) ?? emptyTally(),
    })),
    byUnit: (o.units ?? []).map((u) => ({
      id: u.id,
      name: u.title,
      tally: units.get(u.id) ?? emptyTally(),
    })),
    hardest: hardestIn(counted, entries),
    rounds: o.history.rounds,
    partial: cutOf(o.history, o.limits),
    essays: essayAverage(counted, entries),
  };
}
