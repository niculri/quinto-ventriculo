// The bands over the curriculum's columns: the cycles, a year (with «✓ Pasé el año») and a semester (a link to the
// semester's page when the site has one, and its «✓ Pasado» and «Cursando», each showing how many are already so).
import { Link } from 'react-router';
import { BANDS, CARD } from '../model/layout';
import type { CurriculumLayout } from '../model/layout';
import { creditsText, semesterName, yearName } from '../model/names';
import type { CurriculumStatus, GroupState } from '../model/status';
import { GroupButton } from './GroupButton';
import { curriculumHeadersStrings as s } from './strings/CurriculumHeaders.strings';

/** How many courses of some semesters are in a status; null without «Mi avance». */
export type GroupOf = (semesters: number[], value: CurriculumStatus) => GroupState;

export function CycleBands({ layout }: { layout: CurriculumLayout }) {
  return layout.cycles.map(({ cycle, x, width }) => (
    <p
      key={cycle.name}
      className="absolute truncate border-b-2 border-brand/40 pb-1 text-[11px] font-semibold tracking-wide text-muted uppercase"
      style={{ left: x, top: 0, width }}
    >
      {s.cycle(cycle.name, cycle.degree, creditsText(cycle.credits))}
    </p>
  ));
}

export function YearBand({
  band: { year, x, width, credits },
  groupOf,
  onYear,
}: {
  band: CurriculumLayout['years'][number];
  groupOf: GroupOf | null;
  onYear: (year: number, label: string) => void;
}) {
  const name = yearName(year);
  const passed = groupOf ? groupOf([2 * year - 1, 2 * year], 'passed') : null;
  return (
    <div
      className="absolute flex items-center justify-between gap-2"
      style={{ left: x, top: BANDS.cycle, width, height: BANDS.year }}
    >
      <p className="text-sm font-semibold">
        {name} <span className="text-xs font-normal text-muted">{creditsText(credits)}</span>
      </p>
      {passed ? (
        <GroupButton
          tone="passed"
          state={passed}
          label={s.passedLabel(name)}
          onClick={() => onYear(year, name)}
        >
          {s.passedYear}
        </GroupButton>
      ) : null}
    </div>
  );
}

export function SemesterBand({
  semester,
  x,
  credits,
  href,
  groupOf,
  onSemester,
}: {
  semester: number;
  x: number;
  credits: number;
  href: string | null;
  groupOf: GroupOf | null;
  onSemester: (semester: number, to: CurriculumStatus, label: string) => void;
}) {
  const name = semesterName(semester);
  const progress = groupOf !== null;
  return (
    <div
      className="absolute flex flex-col justify-center gap-1"
      style={{ left: x, top: BANDS.cycle + BANDS.year, width: CARD.width, height: BANDS.semester }}
    >
      <p className="flex items-baseline gap-1.5 text-sm font-medium whitespace-nowrap">
        {href ? (
          <Link to={href} className="text-brand underline-offset-2 hover:underline">
            {name}
          </Link>
        ) : (
          <span className="text-muted">{name}</span>
        )}
        <span className="text-xs font-normal text-muted">{creditsText(credits)}</span>
      </p>
      {/* Kept, invisible, without «Mi avance»: the semester's name stays where it is when the buttons come. */}
      <div className={`flex gap-1 ${progress ? '' : 'invisible'}`} aria-hidden={!progress}>
        <GroupButton
          tone="passed"
          state={groupOf ? groupOf([semester], 'passed') : null}
          label={s.passedLabel(name)}
          onClick={() => onSemester(semester, 'passed', name)}
        >
          {s.passed}
        </GroupButton>
        <GroupButton
          tone="studying"
          state={groupOf ? groupOf([semester], 'studying') : null}
          label={s.studyingLabel(name)}
          onClick={() => onSemester(semester, 'studying', name)}
        >
          {s.studying}
        </GroupButton>
      </div>
    </div>
  );
}
