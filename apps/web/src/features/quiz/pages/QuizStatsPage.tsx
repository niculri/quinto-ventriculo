// A test's statistics, a page of its own like the gymkana's: a tab per section, with how its rounds have gone and a
// round of the questions missed most or not seen.
import { useRef } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { isResumable } from '@qv/quiz';
import type { QuizDetail } from '@qv/schema';
import { useTitle } from '../../../shared/hooks/useTitle';
import { paths } from '../../../shared/lib/paths';
import type { CourseRef } from '../../../shared/lib/paths';
import { Canonical } from '../../../shared/ui/Canonical';
import { Loading } from '../../../shared/ui/Loading';
import { ErrorWithRetry } from '../../../shared/ui/Notice';
import { NotFoundPage } from '../../../shared/ui/NotFoundPage';
import { PageError, PageLoading } from '../../../shared/ui/PageStates';
import { page } from '../../../shared/ui/styles';
import { PageCrumbs } from '../../catalog/components/AdminMarks';
import { HISTORY_ANSWERS, HISTORY_ROUNDS } from '../api/repository';
import type { SavedSection } from '../api/repository';
import { NoRounds, QuizStats } from '../components/QuizStats';
import { SectionTabs } from '../components/SectionTabs';
import { useQuizSession } from '../hooks/useQuizSession';
import { useQuizStatsPage } from '../hooks/useQuizStatsPage';
import type { QuizStatsView, SectionData } from '../hooks/useQuizStatsPage';
import { quizStats } from '../model/stats';
import { quizStatsPageStrings as s } from './strings/QuizStatsPage.strings';

type Ready = Extract<QuizStatsView, { kind: 'ready' }>;

const LIMITS = { rounds: HISTORY_ROUNDS, answers: HISTORY_ANSWERS };

function SectionStats({
  quiz,
  course,
  view,
  data,
  saved,
}: {
  quiz: QuizDetail;
  course: CourseRef;
  view: Ready;
  data: SectionData;
  saved: SavedSection | undefined;
}) {
  const { section } = view;
  const navigate = useNavigate();
  const session = useQuizSession({
    quizId: quiz.id,
    section: data.detail,
    saved,
    showCover: true,
    unitIds: section.units?.map((u) => u.id) ?? [],
  });
  const test = paths.quiz(course, quiz, quiz.sections.length > 1 ? section.id : null);
  if (!data.history.rounds.length) {
    return (
      <NoRounds
        test={test}
        tabs={quiz.sections.length > 1}
        weeks={(section.units?.length ?? 0) > 1}
      />
    );
  }
  const stats = quizStats({ ...data, units: section.units, limits: LIMITS });
  return (
    <QuizStats
      stats={stats}
      replacing={!!session.round && isResumable(session.round)}
      onPractice={(ids) => {
        session.actions.practice(ids, session.preferences);
        void navigate(test, { state: { inRound: true } });
      }}
    />
  );
}

function Body({ view }: { view: Ready }) {
  const { quiz, section, data, failed } = view;
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);
  let body;
  if (failed) body = <ErrorWithRetry error={failed.error} onRetry={() => void failed.refetch()} />;
  else if (!data) body = <Loading text={s.loading} />;
  else
    body = (
      <SectionStats
        // Each tab has its own round, so another tab starts over.
        key={section.id}
        quiz={quiz}
        course={view.found.course}
        view={view}
        data={data}
        saved={view.saved[section.id]}
      />
    );
  return (
    <>
      <p className="mt-1 text-sm text-muted">{s.firstTry}</p>
      {quiz.sections.length > 1 ? (
        <SectionTabs
          sections={quiz.sections}
          active={quiz.sections.findIndex((x) => x.id === section.id)}
          tabsRef={tabsRef}
          onTab={view.onTab}
        />
      ) : null}
      <div className="mt-6">{body}</div>
    </>
  );
}

/** The frame of the assessment's pages (as the gymkana's statistics): breadcrumbs, title and the course. */
function StatsFrame({ view, children }: { view: Ready; children: ReactNode }) {
  const { semester, course } = view.found;
  const { assessment, quiz } = view;
  const onlyTest = assessment.quizzes.length === 1;
  useTitle(s.tabTitle(quiz.title, course.name, assessment.name));
  return (
    <div className={page}>
      <PageCrumbs
        thing={['quiz', quiz.id]}
        items={[
          { label: s.home, to: paths.home },
          { label: semester.name, to: paths.semester(semester.number) },
          { label: course.name, to: paths.course(course) },
          { label: assessment.name, to: paths.assessment(course, assessment.id) },
          ...(onlyTest
            ? []
            : [{ label: s.tests, to: paths.assessmentTests(course, assessment.id) }]),
          { label: onlyTest ? s.tests : quiz.title, to: paths.quiz(course, quiz) },
          { label: s.title },
        ]}
      />
      <h1 className="font-serif text-3xl font-semibold tracking-tight">{s.title}</h1>
      <p className="mt-1 text-sm text-muted">
        {course.name} · {assessment.name}
      </p>
      {children}
    </div>
  );
}

export function QuizStatsPage() {
  const view = useQuizStatsPage();
  if (view.kind === 'error') {
    const q = view.query;
    return <PageError error={q.error} onRetry={() => void q.refetch()} />;
  }
  if (view.kind === 'loading') return <PageLoading />;
  if (view.kind === 'notFound') return <NotFoundPage />;
  if (view.kind === 'canonical') return <Canonical path={view.path} />;
  return (
    <StatsFrame view={view}>
      <Body view={view} />
    </StatsFrame>
  );
}
