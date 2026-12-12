// What a practice test page reads, with its keys: the test, a section's questions, what the user has saved of it,
// its history and what the user did with each question.
import { queryOptions } from '@tanstack/react-query';
import type { ApiClient } from '../../../shared/lib/api';
import { CONTENT_QUERY } from '../../../shared/lib/contentQuery';
import type { QuizRepository, SavedQuiz } from './repository';
import { StepSaver } from './StepSaver';

export const quizKeys = {
  detail: (id: string | null, published = false) =>
    published ? (['quiz', id, 'published'] as const) : (['quiz', id] as const),
  section: (id: string | null, sectionId: string | null, published = false) =>
    published
      ? (['quiz-section', id, sectionId, 'published'] as const)
      : (['quiz-section', id, sectionId] as const),
  savedAll: ['quiz-progress'] as const,
  saved: (quizId: string) => ['quiz-progress', quizId] as const,
  history: (quizId: string, sectionId: string) =>
    ['quiz-progress', quizId, 'history', sectionId] as const,
  status: (quizId: string) => ['quiz-progress', quizId, 'status'] as const,
};

/** `published`: the admin mode reads the test as the students have it (see `useStudentsHave`). */
export const quizDetailQuery = (api: ApiClient, id: string | null, published = false) =>
  queryOptions({
    queryKey: quizKeys.detail(id, published),
    queryFn: ({ signal }) => api.quiz(id!, signal, { published }),
    meta: CONTENT_QUERY,
    enabled: !!id,
    staleTime: 5 * 60_000,
  });

// Its signed photos are signed again by the page itself when they are about to expire (shared/hooks/useSignedImage).
export const quizSectionQuery = (
  api: ApiClient,
  id: string | null,
  sectionId: string | null,
  published = false,
) =>
  queryOptions({
    queryKey: quizKeys.section(id, sectionId, published),
    queryFn: ({ signal }) => api.quizSection(id!, sectionId!, signal, { published }),
    meta: CONTENT_QUERY,
    enabled: !!id && !!sectionId,
    staleTime: 10 * 60_000,
    gcTime: 45 * 60_000,
  });

// The page keeps the cache current as it saves. A read waits for the steps still being saved, also by a page already
// left, so it does not bring back a round older than the one on screen; if some could not be saved, the cache stays.
export const savedQuizQuery = (quiz: QuizRepository, quizId: string | null) =>
  queryOptions({
    queryKey: quizKeys.saved(quizId ?? ''),
    queryFn: async ({ client, queryKey }): Promise<SavedQuiz> => {
      const unsaved = await StepSaver.settle(quiz, quizId!);
      const cached = unsaved ? client.getQueryData<SavedQuiz>(queryKey) : undefined;
      return cached ?? quiz.load(quizId!);
    },
    enabled: !!quizId,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

// Read again each time a page shows it: a round may have been answered since.
export const quizHistoryQuery = (quiz: QuizRepository, quizId: string, sectionId: string) =>
  queryOptions({
    queryKey: quizKeys.history(quizId, sectionId),
    queryFn: () => quiz.history(quizId, sectionId),
  });

// Read with the page and again once each answer is saved: «Cuáles preguntas» counts what was answered since.
export const questionStatusQuery = (quiz: QuizRepository, quizId: string | null) =>
  queryOptions({
    queryKey: quizKeys.status(quizId ?? ''),
    queryFn: () => quiz.questionStatus(quizId!),
    enabled: !!quizId,
  });
