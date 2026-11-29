// What the «Resultados» tab shows of a gymkana's writing mode: its rounds' totals, by priority and by region, the
// stations missed most and the rounds, with the student's own corrections of the last round.
import { score } from '@qv/gymkana';
import type { CaRound } from '@qv/gymkana';
import type { PastAnswer, PastRound, QuizHistory } from '@qv/schema/user';
import { cutOf, emptyTally, hardestOf, tallyBy } from '../../quiz/model/tallies';
import type { Cut, Limits, Tally } from '../../quiz/model/tallies';
import { answerId } from './saving';
import type { GymkanaStations, Station } from './stations';

interface HardStation {
  station: Station;
  answered: number;
  wrong: number;
}

export interface GymkanaResults {
  finished: number;
  totals: Tally;
  byPriority: (Tally & { priority: number })[];
  byRegion: (Tally & { tag: string; label: string })[];
  hardest: HardStation[];
  rounds: PastRound[];
  partial: Cut | null;
}

/**
 * The section's round as the student left it, its verdicts turned around included. Its answers are matched by
 * station, not by place: a round restored without a station the gymkana no longer has keeps the rest, moved up.
 */
function corrected(
  history: QuizHistory,
  current: CaRound | null,
  byKey: ReadonlyMap<string, Station>,
) {
  const own = new Map(
    current
      ? current.stations.flatMap((key, i) => {
          const result = current.results[i];
          return result ? [[answerId(byKey.get(key)!), result.correct] as const] : [];
        })
      : [],
  );
  const answers: PastAnswer[] = history.answers.map((a) => {
    const correct = a.roundId === current?.id ? own.get(a.questionId) : undefined;
    return correct === undefined ? a : { ...a, correct };
  });
  const rounds = history.rounds.map((r) => {
    if (r.id !== current?.id) return r;
    const s = score(current);
    return { ...r, answered: s.answered, correct: s.right };
  });
  return { answers, rounds };
}

export function gymkanaResults(
  history: QuizHistory,
  data: GymkanaStations,
  current: CaRound | null,
  limits: Limits,
): GymkanaResults {
  const byKey = new Map(data.stations.map((s) => [s.key, s]));
  const { answers, rounds } = corrected(history, current, byKey);
  const byAnswer = new Map(data.stations.map((s) => [answerId(s), s]));
  // Only the answers of the rounds read: with more rounds than read, older answers would count in no total.
  const read = new Set(rounds.map((r) => r.id));
  const counted = answers.flatMap((a) => {
    const station = byAnswer.get(a.questionId);
    return station && read.has(a.roundId) ? [{ station, correct: a.correct }] : [];
  });
  const right = (x: { correct: boolean }) => x.correct;
  const priorities = tallyBy(counted, (x) => x.station.priority, right);
  const regions = tallyBy(counted, (x) => x.station.region, right);
  const stations = tallyBy(counted, (x) => x.station.key, right);
  const present = [...new Set(data.stations.map((s) => s.priority))]
    .filter((p): p is number => p !== null)
    .sort((a, b) => a - b);
  return {
    finished: rounds.filter((r) => r.status === 'finished').length,
    totals: rounds.reduce(
      (t, r) => ({ answered: t.answered + r.answered, right: t.right + r.correct }),
      emptyTally(),
    ),
    byPriority: present.map((priority) => ({
      priority,
      ...(priorities.get(priority) ?? emptyTally()),
    })),
    byRegion: data.places.regions.map((r) => ({
      tag: r.tag,
      label: r.label,
      ...(regions.get(r.tag) ?? emptyTally()),
    })),
    hardest: hardestOf(stations, (key) => byKey.get(key)!.name).map(({ key, ...missed }) => ({
      station: byKey.get(key)!,
      ...missed,
    })),
    rounds,
    partial: cutOf(history, limits),
  };
}
