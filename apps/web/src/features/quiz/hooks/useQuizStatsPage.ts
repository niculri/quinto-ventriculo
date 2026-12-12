// What a test's statistics page shows: an error, «loading», not found, a redirect to its own address, or the test with
// its tab (`?section=`, or the one the test opens with) and that tab's questions, what the student did and its history.
import { useState } from 'react';
import { useSearchParams, useParams } from 'react-router';
import type { UseQueryResult } from '@tanstack/react-query';
import type { QuizDetail, QuizSectionDetail, QuizSectionSummary } from '@qv/schema';
import type { QuestionStatus, QuizHistory } from '@qv/schema/user';
import { readClock } from '../../../shared/lib/clock';
import { paths } from '../../../shared/lib/paths';
import { findCourse } from '../../catalog/model/catalog';
import { useCatalog } from '../../catalog/hooks/useCatalog';
import type { SavedQuiz } from '../api/repository';
import { rememberedTab } from '../api/tab';
import { lastUsedTab } from '../model/tab';
import { quizIn } from './useQuizPage';
import type { Found } from './useQuizPage';
import {
  useQuestionStatus,
  useQuizDetail,
  useQuizHistory,
  useQuizSection,
  useSavedQuiz,
} from './useQuizData';

export interface SectionData {
  detail: QuizSectionDetail;
  statuses: readonly QuestionStatus[];
  history: QuizHistory;
}

export type QuizStatsView =
  | { kind: 'error'; query: UseQueryResult }
  | { kind: 'loading' }
  | { kind: 'notFound' }
  | { kind: 'canonical'; path: string }
  | {
      kind: 'ready';
      quiz: QuizDetail;
      found: Found;
      assessment: Found['course']['assessments'][number];
      saved: SavedQuiz;
      section: QuizSectionSummary;
      /** The tab's data; null while it is read, with the query that failed if one did. */
      data: SectionData | null;
      failed: UseQueryResult | null;
      onTab: (sectionId: string) => void;
    };

/**
 * Read again since the page opened (or failed to be): what the cache kept from before a round is not shown, so the
 * figures and the rounds do not change once on screen.
 */
const readSince = (q: UseQueryResult, openedAt: number) =>
  q.data !== undefined && (q.dataUpdatedAt >= openedAt || q.errorUpdatedAt >= openedAt);

export function useQuizStatsPage(): QuizStatsView {
  const [openedAt] = useState(() => readClock());
  const { courseId = '', number = '', assessment = '', quizSlug = '' } = useParams();
  const [search, setSearch] = useSearchParams();
  const catalog = useCatalog();
  const found = catalog.data ? findCourse(catalog.data, courseId) : null;
  const summary = quizIn(found, courseId, assessment, quizSlug);
  const quiz = useQuizDetail(summary?.id ?? null);
  const saved = useSavedQuiz(quiz.data?.id ?? null);
  const sections = quiz.data?.sections ?? [];
  const wanted = sections.find((x) => x.id === search.get('section'));
  const opened =
    quiz.data && saved.data
      ? lastUsedTab(quiz.data, saved.data, rememberedTab(quiz.data.id))
      : null;
  const active = wanted ?? sections.find((x) => x.id === opened) ?? null;
  const detail = useQuizSection(quiz.data?.id ?? null, active?.id ?? null);
  const status = useQuestionStatus(quiz.data?.id ?? null);
  const history = useQuizHistory(quiz.data?.id ?? null, active?.id ?? null);

  const failedPage = [catalog, quiz, saved].find((q) => q.isLoadingError);
  if (failedPage) return { kind: 'error', query: failedPage };
  if (!catalog.data) return { kind: 'loading' };
  if (!found || !summary) return { kind: 'notFound' };
  // As the test's page: the round saved is read again before its tab and its round are taken, so neither changes on
  // screen, and a round practiced from here is not lost under a reading that left before it.
  if (!quiz.data || !saved.data || !active || (saved.isFetching && !saved.isFetchedAfterMount)) {
    return { kind: 'loading' };
  }
  const { semester, course } = found;
  const inAssessment = course.assessments.find((a) => a.id === quiz.data.assessmentId);
  if (!inAssessment) return { kind: 'notFound' };
  if (String(semester.number) !== number) {
    return { kind: 'canonical', path: paths.quizStats(course, quiz.data, wanted?.id) };
  }
  const failed = [detail, status, history].find((q) => q.isLoadingError) ?? null;
  return {
    kind: 'ready',
    quiz: quiz.data,
    found,
    assessment: inAssessment,
    saved: saved.data,
    section: active,
    data:
      detail.data &&
      status.data &&
      history.data &&
      readSince(status, openedAt) &&
      readSince(history, openedAt)
        ? { detail: detail.data, statuses: status.data, history: history.data }
        : null,
    failed,
    onTab: (sectionId) => setSearch({ section: sectionId }, { replace: true }),
  };
}
