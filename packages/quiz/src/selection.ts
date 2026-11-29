// Which of the chosen questions go into a round: «Cuáles preguntas» by what the student did with each, and a sample
// at random when the round takes fewer than all of them.
import type { Only } from './preferences';
import { shuffled } from './round';
import type { Random } from './round';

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

/** `count` of the items at random, in their own order; 0 or more than there are: all of them. */
export function sample<T>(items: readonly T[], count: number, random: Random = Math.random): T[] {
  if (!count || count >= items.length) return items.slice();
  const picked = new Set(
    shuffled(
      items.map((_, i) => i),
      random,
    ).slice(0, count),
  );
  return items.filter((_, i) => picked.has(i));
}
