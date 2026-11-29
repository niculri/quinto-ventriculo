// The arithmetic of a results page, by any key (a group, a week, a region, a station): how many were answered and how
// many right, the ones missed most, and what of a history was read only in part.
import type { QuizHistory } from '@qv/schema/user';
import { correctPercent } from '@qv/study';

export interface Tally {
  answered: number;
  right: number;
}

export interface Missed<K> {
  key: K;
  answered: number;
  wrong: number;
}

export interface Limits {
  rounds: number;
  answers: number;
}

/** What was read only in part: the last rounds or the last answers (null: all of them). */
export interface Cut {
  rounds: number | null;
  answers: number | null;
}

export const HARDEST = 10;

export const emptyTally = (): Tally => ({ answered: 0, right: 0 });

/** Each item counted under its key (none: not counted), right or not. */
export function tallyBy<T, K>(
  items: Iterable<T>,
  keyOf: (item: T) => K | null,
  right: (item: T) => boolean,
): Map<K, Tally> {
  const out = new Map<K, Tally>();
  for (const item of items) {
    const key = keyOf(item);
    if (key === null) continue;
    const t = out.get(key) ?? emptyTally();
    out.set(key, { answered: t.answered + 1, right: t.right + (right(item) ? 1 : 0) });
  }
  return out;
}

/** The keys missed at least once: most misses first, then the larger share missed, then by name; at most ten. */
export function hardestOf<K>(
  tallies: ReadonlyMap<K, Tally>,
  nameOf: (key: K) => string,
): Missed<K>[] {
  const out: Missed<K>[] = [];
  for (const [key, t] of tallies) {
    if (t.right < t.answered) out.push({ key, answered: t.answered, wrong: t.answered - t.right });
  }
  return out
    .sort(
      (a, b) =>
        b.wrong - a.wrong ||
        b.wrong / b.answered - a.wrong / a.answered ||
        nameOf(a.key).localeCompare(nameOf(b.key), 'es'),
    )
    .slice(0, HARDEST);
}

/** A history read up to its limits may have more: what was read only in part, or null if all of it. */
export function cutOf(history: QuizHistory, limits: Limits): Cut | null {
  const rounds = history.rounds.length >= limits.rounds ? limits.rounds : null;
  const answers = history.answers.length >= limits.answers ? limits.answers : null;
  return rounds === null && answers === null ? null : { rounds, answers };
}

/** The share of right answers as the rest of the site rounds it (100 only if all, 0 only if none); 0 without any. */
export const percent = (t: Tally) => correctPercent({ answers: t.answered, correct: t.right }) ?? 0;
