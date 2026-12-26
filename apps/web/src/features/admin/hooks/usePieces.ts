// «Publicaciones» piece by piece: what waits, the history, a piece, and publishing or answering.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CardAnswer, PieceHistoryQuery, PublicationRequest } from '@qv/schema/http';
import { useCatalog } from '../../catalog/hooks/useCatalog';
import { newsKeys } from '../../news/api/queries';
import { useApi } from '../../../shared/hooks/useApi';
import { useRefreshContent } from '../../../shared/hooks/useRefreshContent';
import { announcementKeys } from '../api/announcements';
import {
  changesQuery,
  entriesQuery,
  historyQuery,
  pieceKeys,
  pieceQuery,
  waitingQuery,
} from '../api/pieces';

export const useWaitingPieces = () => useQuery(waitingQuery(useApi()));
export const usePieceHistory = (query: PieceHistoryQuery) =>
  useInfiniteQuery(historyQuery(useApi(), query));
export const usePiece = (id: string) => useQuery(pieceQuery(useApi(), id));
export const usePieceChanges = (id: string, version: number) =>
  useInfiniteQuery(changesQuery(useApi(), id, version));
export const usePieceEntries = (id: string, q: string) => useQuery(entriesQuery(useApi(), id, q));

/** All of them or none. An error also reads everything again: something was not as the panel showed it, or the answer
 * was lost after publishing. */
export function usePublishPieces() {
  const api = useApi();
  const client = useQueryClient();
  const refreshContent = useRefreshContent();
  return useMutation({
    mutationFn: (body: PublicationRequest) => api.publishPieces(body),
    onSettled: () => {
      refreshContent();
      void client.invalidateQueries({ queryKey: announcementKeys.list });
      void client.invalidateQueries({ queryKey: newsKeys.feed });
      return client.invalidateQueries({ queryKey: pieceKeys.all });
    },
  });
}

export function useAnswerPiece(id: string, version: number) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (answer: CardAnswer) => api.answerPiece(id, version, answer),
    onSettled: () => client.invalidateQueries({ queryKey: pieceKeys.all }),
  });
}

/** «Anatomía I, Certamen 3», with the ids until the catalog arrives and for what it does not have yet. */
export function usePlaceNames() {
  const catalog = useCatalog();
  const courses = catalog.data?.semesters.flatMap((s) => s.courses) ?? [];
  return {
    courses,
    courseName: (id: string) => courses.find((c) => c.id === id)?.name ?? id,
    placeName: (place: { courseId: string | null; assessmentId: string | null }) => {
      if (!place.courseId) return null;
      const course = courses.find((c) => c.id === place.courseId);
      const name = course?.name ?? place.courseId;
      if (!place.assessmentId) return name;
      const assessment = course?.assessments.find((a) => a.id === place.assessmentId);
      return `${name}, ${assessment?.name ?? place.assessmentId.split('/').at(-1)!}`;
    },
  };
}
