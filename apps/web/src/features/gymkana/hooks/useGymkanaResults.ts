// The «Resultados» tab's data: the section's history of the writing mode, read each time the tab opens, with the
// stations of today and the round as the student left it.
import { useQuery } from '@tanstack/react-query';
import type { CaRound } from '@qv/gymkana';
import { useQuizRepository } from '../../quiz/api/context';
import { quizHistoryQuery } from '../../quiz/api/queries';
import { HISTORY_ANSWERS, HISTORY_ROUNDS } from '../../quiz/api/repository';
import { CA_SECTION } from '../model/saving';
import { gymkanaResults } from '../model/results';
import type { GymkanaStations } from '../model/stations';

export function useGymkanaResults({
  quizId,
  data,
  round,
}: {
  quizId: string;
  data: GymkanaStations;
  round: CaRound | null;
}) {
  const history = useQuery(quizHistoryQuery(useQuizRepository(), quizId, CA_SECTION));
  const results = history.data
    ? gymkanaResults(history.data, data, round, {
        rounds: HISTORY_ROUNDS,
        answers: HISTORY_ANSWERS,
      })
    : null;
  return { results, error: history.error, retry: () => void history.refetch() };
}
