// «La carrera»: the degree's curriculum when the catalog says there is one (it can take the whole window); without
// one, every semester grouped by year, with its courses and how much material each has.
import { useTitle } from '../../../shared/hooks/useTitle';
import { paths } from '../../../shared/lib/paths';
import type { Catalog, SemesterWithCourses } from '@qv/schema';
import { ErrorWithRetry } from '../../../shared/ui/Notice';
import { Loading } from '../../../shared/ui/Loading';
import { page } from '../../../shared/ui/styles';
import { Breadcrumbs } from '../../../shared/ui/Breadcrumbs';
import { yearOfSemester } from '../../catalog/model/catalog';
import { careerPageStrings as s } from './strings/CareerPage.strings';
import { catalogStrings } from '../../../shared/strings/catalog.strings';
import { useCatalog } from '../../catalog/hooks/useCatalog';
import { SemesterCard } from '../components/SemesterCard';
import { useCurriculum } from '../../curriculum/hooks/useCurriculum';
import { CurriculumView } from '../../curriculum/components/CurriculumView';
import { CurriculumSkeleton } from '../../curriculum/components/CurriculumSkeleton';
import { useWideMap } from '../../curriculum/hooks/useWideMap';
import type { Curriculum } from '@qv/schema/curriculum';

export function CareerPage() {
  const catalog = useCatalog();
  // The catalog says which page this is before the curriculum is asked for; until it comes, a mark that is neither the
  // list nor the map, so that neither shape shows and changes to the other.
  const curriculum = useCurriculum(catalog.data?.hasCurriculum === true);
  const [wide, setWide] = useWideMap();
  useTitle(s.title);
  return (
    // At full width only the curriculum stays, in the same place of the tree: what is selected and filtered stays too.
    <div className={wide ? WIDE : page}>
      {wide ? null : (
        <>
          <Breadcrumbs items={[{ label: s.home, to: paths.home }, { label: s.title }]} />
          <h1 className="font-serif text-3xl font-semibold tracking-tight">{s.title}</h1>
        </>
      )}
      <CareerBody catalog={catalog} curriculum={curriculum} wide={wide} onWide={setWide} />
    </div>
  );
}

function CareerBody({
  catalog,
  curriculum,
  wide,
  onWide,
}: {
  catalog: ReturnType<typeof useCatalog>;
  curriculum: ReturnType<typeof useCurriculum>;
  wide: boolean;
  onWide: (on: boolean) => void;
}) {
  const failed = catalog.isError
    ? catalog
    : curriculum.isError && curriculum.data === undefined
      ? curriculum
      : null;
  if (failed)
    return (
      <ErrorWithRetry
        error={failed.error}
        onRetry={() => void failed.refetch()}
        className="mt-8 max-w-lg"
      />
    );
  if (!catalog.data) return <Loading />;
  if (!catalog.data.hasCurriculum || curriculum.data === null)
    return <Semesters catalog={catalog.data} />;
  if (!curriculum.data) return <CurriculumSkeleton />;
  return (
    <CareerCurriculum
      curriculum={curriculum.data}
      catalog={catalog.data}
      wide={wide}
      onWide={onWide}
    />
  );
}

/** The curriculum at the window's full width: the window's height, the map taking what the controls leave. */
const WIDE = 'flex h-dvh flex-col px-4 pt-4 pb-4 sm:px-6';

/** dd-mm-yyyy, as the site writes dates. */
const dayText = (iso: string) => iso.split('-').reverse().join('-');

function CareerCurriculum({
  curriculum,
  catalog,
  wide,
  onWide,
}: {
  curriculum: Curriculum;
  catalog: Catalog;
  wide: boolean;
  onWide: (on: boolean) => void;
}) {
  return (
    <div className={wide ? 'flex min-h-0 flex-1 flex-col' : 'mt-2'}>
      {wide ? null : <p className="mb-6 text-muted">{s.lead}</p>}
      <CurriculumView curriculum={curriculum} catalog={catalog} wide={wide} onWide={onWide} />
      {wide ? null : (
        <p className="mt-3 text-xs text-muted">
          {s.source(curriculum.source, dayText(curriculum.reviewedOn))}
        </p>
      )}
    </div>
  );
}

function Semesters({ catalog }: { catalog: Catalog }) {
  const byYear = new Map<number, SemesterWithCourses[]>();
  for (const semester of catalog.semesters) {
    const y = yearOfSemester(semester.number);
    byYear.set(y, [...(byYear.get(y) ?? []), semester]);
  }
  return (
    <section className="mt-8" aria-label={s.semesters}>
      <div className="space-y-8">
        {[...byYear].map(([year, semesters]) => (
          <div key={year}>
            <h2 className="mb-3 font-serif text-xl font-semibold">
              {s.years[year - 1] ?? s.nthYear(year)}
              {s.year}
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2">
              {semesters.map((semester) => (
                <li key={semester.number}>
                  <SemesterCard semester={semester} catalog={catalog} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {catalog.hiddenSemesters ? (
        <p className="mt-8 text-muted">{catalogStrings.moreSemestersSoon}</p>
      ) : null}
    </section>
  );
}
