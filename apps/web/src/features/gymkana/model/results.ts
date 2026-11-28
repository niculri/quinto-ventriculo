// What the «Resultados» tab shows of a gymkana's writing mode: its rounds' totals, by priority and by region, the
// stations missed most and the rounds, with the student's own corrections of the last round.
import { score } from '@qv/gymkana';
import type { CaRound } from '@qv/gymkana';
import type { PastAnswer, PastRound, QuizHistory } from '@qv/schema/user';
import { answerId } from './saving';
import type { GymkanaStations, Station } from './stations';

export interface Tally {
  answered: number;
  right: number;
}

export interface HardStation {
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
  /** How far back it reads, when there is more before: then everything counts only that. */
  partial: Limits | null;
}

export const HARDEST = 10;

export interface Limits {
  rounds: number;
  answers: number;
}

const empty = (): Tally => ({ answered: 0, right: 0 });

function add(tallies: Map<string | number, Tally>, key: string | number | null, right: boolean) {
  if (key === null) return;
  const t = tallies.get(key) ?? empty();
  tallies.set(key, { answered: t.answered + 1, right: t.right + (right ? 1 : 0) });
}

/** The section's round as the student left it: its verdicts, with the ones turned around. */
function corrected(history: QuizHistory, current: CaRound | null) {
  const answers: PastAnswer[] = history.answers.map((a) => {
    const own = a.roundId === current?.id ? current.results[a.position] : null;
    return own ? { ...a, correct: own.correct } : a;
  });
  const rounds = history.rounds.map((r) => {
    if (r.id !== current?.id) return r;
    const s = score(current);
    return { ...r, answered: s.answered, correct: s.right };
  });
  return { answers, rounds };
}

function hardestOf(tallies: Map<string | number, Tally>, byKey: ReadonlyMap<string, Station>) {
  const out: HardStation[] = [];
  for (const [key, t] of tallies) {
    if (t.right < t.answered) {
      out.push({
        station: byKey.get(String(key))!,
        answered: t.answered,
        wrong: t.answered - t.right,
      });
    }
  }
  return out
    .sort(
      (a, b) =>
        b.wrong - a.wrong ||
        b.wrong / b.answered - a.wrong / a.answered ||
        a.station.name.localeCompare(b.station.name, 'es'),
    )
    .slice(0, HARDEST);
}

export function gymkanaResults(
  history: QuizHistory,
  data: GymkanaStations,
  current: CaRound | null,
  limits: Limits,
): GymkanaResults {
  const { answers, rounds } = corrected(history, current);
  const byAnswer = new Map(data.stations.map((s) => [answerId(s), s]));
  const byKey = new Map(data.stations.map((s) => [s.key, s]));
  const priorities = new Map<string | number, Tally>();
  const regions = new Map<string | number, Tally>();
  const stations = new Map<string | number, Tally>();
  for (const a of answers) {
    const station = byAnswer.get(a.questionId);
    if (!station) continue;
    add(priorities, station.priority, a.correct);
    add(regions, station.region, a.correct);
    add(stations, station.key, a.correct);
  }
  const present = [...new Set(data.stations.map((s) => s.priority))]
    .filter((p): p is number => p !== null)
    .sort((a, b) => a - b);
  return {
    finished: rounds.filter((r) => r.status === 'finished').length,
    totals: rounds.reduce(
      (t, r) => ({ answered: t.answered + r.answered, right: t.right + r.correct }),
      empty(),
    ),
    byPriority: present.map((priority) => ({ priority, ...(priorities.get(priority) ?? empty()) })),
    byRegion: data.places.regions.map((r) => ({
      tag: r.tag,
      label: r.label,
      ...(regions.get(r.tag) ?? empty()),
    })),
    hardest: hardestOf(stations, byKey),
    rounds,
    partial:
      history.answers.length >= limits.answers || history.rounds.length >= limits.rounds
        ? limits
        : null,
  };
}

/** The share of right answers, rounded; 0 without answers. */
export const percent = (t: Tally) => (t.answered ? Math.round((100 * t.right) / t.answered) : 0);
