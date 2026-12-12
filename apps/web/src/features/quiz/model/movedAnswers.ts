// What a round restored with a new id brings from the round it was saved as: its id and, for each answer kept, its
// place there and its place now, so the users database moves those answers instead of leaving them behind.
import type { Round } from '@qv/quiz';
import type { MovedAnswers } from '@qv/schema/user';

export function movedAnswers(saved: unknown, round: Round | null): MovedAnswers | null {
  if (!round || typeof saved !== 'object' || saved === null) return null;
  const { id, queue } = saved as { id?: unknown; queue?: unknown };
  if (typeof id !== 'string' || id === round.id || !Array.isArray(queue)) return null;
  const positions = round.answers.flatMap((a): [number, number][] => {
    const from = queue.indexOf(a.questionId);
    return from < 0 ? [] : [[from, a.position]];
  });
  return positions.length ? { fromRound: id, positions } : null;
}
