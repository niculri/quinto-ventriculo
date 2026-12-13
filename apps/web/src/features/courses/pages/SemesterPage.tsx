// A semester's page, if some course of it has material: its courses, linked when they have it.
import { ArrowRight } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { courseHasMaterial, semesterHasMaterial } from '@qv/schema/http';
import { useTitle } from '../../../shared/hooks/useTitle';
import { paths } from '../../../shared/lib/paths';
import { PageError, PageLoading } from '../../../shared/ui/PageStates';
import { linkCard, page } from '../../../shared/ui/styles';
import { NotFoundPage } from '../../../shared/ui/NotFoundPage';
import { ListMark, PageCrumbs } from '../../catalog/components/AdminMarks';
import { countDecks, countNotes, countTests, materialLabel } from '../../catalog/model/catalog';
import { useCatalog } from '../../catalog/hooks/useCatalog';
import { semesterPageStrings as s } from './strings/SemesterPage.strings';
import { CourseIcon } from '../../../shared/ui/CourseIcon';

export function SemesterPage() {
  const { number } = useParams();
  const catalog = useCatalog();
  const semester = catalog.data?.semesters.find((s) => String(s.number) === number);
  const shown = semester && catalog.data && semesterHasMaterial(catalog.data, semester);
  useTitle(shown ? semester.name : null);
  if (catalog.isError)
    return <PageError error={catalog.error} onRetry={() => void catalog.refetch()} />;
  if (!catalog.data) return <PageLoading />;
  if (!semester || !shown) return <NotFoundPage />;

  return (
    <div className={page}>
      <PageCrumbs
        thing={['semester', semester.number]}
        items={[{ label: s.home, to: paths.home }, { label: semester.name }]}
      />
      <h1 className="font-serif text-3xl font-semibold tracking-tight">{semester.name}</h1>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {semester.courses.map((c) => {
          const material = materialLabel(
            countNotes(c),
            countDecks(catalog.data, c.id),
            countTests(c),
          );
          const has = courseHasMaterial(catalog.data, c);
          const body = (
            <>
              <span
                className={`flex size-10 items-center justify-center rounded-lg ${has ? 'bg-brand-soft text-brand' : 'bg-surface-2 text-muted'}`}
              >
                <CourseIcon emoji={c.emoji} className="size-5" />
              </span>
              <span className="mt-3 block text-base font-semibold">
                {c.name}
                <ListMark thing={['course', c.id]} holder={['semester', semester.number]} />
              </span>
              <span className="mt-1 block text-sm text-muted">{material || s.soon}</span>
            </>
          );
          return (
            <li key={c.id}>
              {has ? (
                <Link to={paths.course(c)} className={`${linkCard} group relative p-5`}>
                  {body}
                  <ArrowRight
                    className="absolute top-5 right-5 size-4 text-muted transition-colors group-hover:text-ink"
                    aria-hidden="true"
                  />
                </Link>
              ) : (
                <div className="rounded-xl border border-dashed border-border-strong p-5 text-muted">
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
