// A course's page, a dashboard: for each assessment, one card per section (notes, tests, Anki) with what it has.
import { useQuery } from '@tanstack/react-query';
import { ChartColumn, Layers, Search } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { courseHasMaterial } from '@qv/schema/http';
import type { Catalog, CourseWithAssessments, SemesterWithCourses } from '@qv/schema';
import { useApi } from '../../../shared/hooks/useApi';
import { useTitle } from '../../../shared/hooks/useTitle';
import { paths } from '../../../shared/lib/paths';
import { Canonical } from '../../../shared/ui/Canonical';
import { PageError, PageLoading } from '../../../shared/ui/PageStates';
import { pageTitle, page } from '../../../shared/ui/styles';
import { NotFoundPage } from '../../../shared/ui/NotFoundPage';
import { PageCrumbs } from '../../catalog/components/AdminMarks';
import { countDecks, countNotes, findCourse, quizIdsOf } from '../../catalog/model/catalog';
import { useCatalog } from '../../catalog/hooks/useCatalog';
import { Heatmap } from '../../stats/components/Heatmap';
import { newsQuery } from '../../news/api/queries';
import { correctionsOfAssessment } from '../../news/model/news';
import { useCourseDecks } from '../hooks/useCourseDecks';
import { joined, withMaterial } from '../model/material';
import { StudyCourseButton } from '../components/StudyCourseButton';
import { AssessmentCards } from '../components/AssessmentCards';
import { coursePageStrings as s } from './strings/CoursePage.strings';
import { assessmentCardsStrings } from '../components/strings/AssessmentCards.strings';
import { ankiCardStrings } from '../components/strings/AnkiCard.strings';
import { CourseIcon } from '../../../shared/ui/CourseIcon';

export function CoursePage() {
  const { courseId = '', number = '' } = useParams();
  const catalog = useCatalog();
  if (catalog.isError)
    return <PageError error={catalog.error} onRetry={() => void catalog.refetch()} />;
  if (!catalog.data) return <PageLoading />;
  const found = findCourse(catalog.data, courseId);
  // A course without anything published does not exist, as an address made up.
  if (!found || !courseHasMaterial(catalog.data, found.course)) return <NotFoundPage />;
  const { semester, course } = found;
  if (String(semester.number) !== number) return <Canonical path={paths.course(course)} />;
  return <CourseView catalog={catalog.data} semester={semester} course={course} />;
}

function CourseView({
  catalog,
  semester,
  course,
}: {
  catalog: Catalog;
  semester: SemesterWithCourses;
  course: CourseWithAssessments;
}) {
  const { data: news } = useQuery(newsQuery(useApi()));
  const decks = useCourseDecks(catalog, course);
  useTitle(course.name);
  const assessments = withMaterial(catalog, course);
  const notes = countNotes(course);
  const quizzes = course.assessments.reduce((t, a) => t + a.quizzes.length, 0);
  const deckCount = countDecks(catalog, course.id);
  const material = joined([
    notes ? s.notes(notes) : '',
    quizzes ? assessmentCardsStrings.tests(quizzes) : '',
    deckCount ? ankiCardStrings.decks(deckCount) : '',
  ]);

  return (
    <div className={page}>
      <PageCrumbs
        thing={['course', course.id]}
        items={[
          { label: s.home, to: paths.home },
          { label: semester.name, to: paths.semester(semester.number) },
          { label: course.name },
        ]}
      />
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 basis-full sm:flex-1">
          <h1 className={`flex items-center gap-3 ${pageTitle}`}>
            <CourseIcon emoji={course.emoji} className="size-7" />
            {course.name}
          </h1>
          <p className="mt-1 text-sm text-muted">{material}</p>
        </div>
        <StudyCourseButton courseId={course.id} />
      </div>

      {decks.decks || quizzes > 0 ? (
        <Heatmap
          scope={`course:${course.id}`}
          deckIds={catalog.anki.decks.filter((d) => d.courseId === course.id).map((d) => d.id)}
          quizIds={quizIdsOf(course)}
          catalog={catalog}
          groupBy="assessment"
          courseId={course.id}
          className="mt-8"
        />
      ) : null}

      {assessments.map((a) => (
        <AssessmentCards
          key={a.id}
          catalog={catalog}
          course={course}
          assessment={a}
          decks={decks}
          corrections={correctionsOfAssessment(news, course.id, a.id)}
        />
      ))}

      {decks.decks ? (
        <p className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <Link
            to={paths.deck(decks.decks.ref)}
            className="inline-flex items-center gap-1.5 text-muted hover:text-ink"
          >
            <Layers className="size-4" aria-hidden="true" />
            {s.allDecks}
          </Link>
          <Link
            to={paths.cards(decks.decks.ref)}
            className="inline-flex items-center gap-1.5 text-muted hover:text-ink"
          >
            <Search className="size-4" aria-hidden="true" />
            {s.seeCards}
          </Link>
          <Link
            to={paths.deckStats(decks.decks.ref)}
            className="inline-flex items-center gap-1.5 text-muted hover:text-ink"
          >
            <ChartColumn className="size-4" aria-hidden="true" />
            {s.stats}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
