// Which of the chosen questions go into a round: «Cuáles preguntas» by what the student did with each, and a sample
// at random when the round takes fewer than all of them, its sets whole.
import type { Only } from './preferences';
import { shuffled } from './round';
import type { Random } from './round';
import { runsOf } from './sets';

/** What the student did with a question, counting only the answers to its current answer. */
export interface QuestionRecord {
  seen: boolean;
  everWrong: boolean;
  lastWrong: boolean;
}

export function passesOnly(only: Only, record: QuestionRecord | undefined): boolean {
  if (only === 'all') return true;
  if (only === 'unseen') return !record?.seen;
  if (only === 'wrong') return record?.everWrong === true;
  return record?.lastWrong === true;
}

/**
 * About `count` of the items at random, in their own order; 0 or more than there are: all of them. A set (`setOf`)
 * enters whole or not at all, and only while it fits in what is left: the round never has more than `count` (save a
 * first set bigger than it), and at most a set's size less.
 */
export function sample<T>(
  items: readonly T[],
  count: number,
  random: Random = Math.random,
  setOf: (item: T) => string | undefined = () => undefined,
): T[] {
  if (!count || count >= items.length) return items.slice();
  const runs = runsOf(items, setOf);
  const picked = new Set<number>();
  let total = 0;
  for (const i of shuffled(
    runs.map((_, k) => k),
    random,
  )) {
    const size = runs[i]!.length;
    // The first one always enters, so a round of sets alone is never empty.
    if (total && total + size > count) continue;
    picked.add(i);
    total += size;
    if (total >= count) break;
  }
  return runs.filter((_, i) => picked.has(i)).flat();
}
