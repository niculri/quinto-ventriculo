// What the curriculum says of one course: its facts, the student's status on it, what it lacks to be taken, what it
// requires and opens (each one selects that course), and a link to its page when the site has its material.
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import type { CurriculumCourse } from '@qv/schema/curriculum';
import { button } from '../../../shared/ui/styles';
import type { Missing } from '../model/eligibility';
import { areaName, creditsText, semesterName } from '../model/names';
import type { CurriculumStatus } from '../model/status';
import { AREA_STRIPE } from './CourseCard';
import { courseDetailsStrings as s } from './strings/CourseDetails.strings';

function missingText(m: Missing) {
  if (m.kind === 'course') return s.missingCourse(m.name, m.studying);
  if (m.kind === 'credits') return s.missingCredits(m.need, m.have);
  return s.missingSemester(semesterName(m.semester));
}

function CourseList({
  title,
  courses,
  onSelect,
}: {
  title: string;
  courses: readonly CurriculumCourse[];
  onSelect: (id: string) => void;
}) {
  return (
    <section className="mt-4">
      <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
      {courses.length ? (
        <ul className="mt-1.5 flex flex-col gap-1">
          {courses.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onSelect(c.id)}
                className="text-left text-sm text-brand underline-offset-2 hover:underline"
              >
                {c.name}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-sm text-muted">{s.none}</p>
      )}
    </section>
  );
}

function StatusButtons({
  status,
  onChange,
}: {
  status: CurriculumStatus;
  onChange: (to: CurriculumStatus) => void;
}) {
  return (
    <div role="group" aria-label={s.statusLabel} className="mt-4 grid grid-cols-3 gap-1.5">
      {s.statuses.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={status === o.value}
          onClick={() => onChange(o.value)}
          className={`${button.base} min-w-0 border px-1 py-1.5 text-xs whitespace-nowrap ${status === o.value ? 'border-brand bg-brand-soft text-ink' : 'border-border bg-surface text-muted hover:bg-surface-2'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** What it lacks to be taken, or that it can be. */
function Lacks({ missing }: { missing: readonly Missing[] }) {
  return missing.length ? (
    <section className="rounded-lg border border-mal bg-mal-soft p-3">
      <h3 className="text-sm font-semibold">{s.missingTitle}</h3>
      <ul className="mt-1 list-disc pl-5 text-sm">
        {missing.map((m) => (
          <li key={m.kind === 'course' ? m.id : m.kind}>{missingText(m)}</li>
        ))}
      </ul>
    </section>
  ) : (
    <p className="text-sm font-medium text-brand">{s.canTake}</p>
  );
}

/**
 * The student's status on the course and, below, what it lacks (when new) or the status in words: both in one cell, the
 * one not shown kept invisible, so that changing the status does not change the height of the details.
 */
function Mine({
  status,
  missing,
  onChange,
}: {
  status: CurriculumStatus;
  missing: readonly Missing[];
  onChange: (to: CurriculumStatus) => void;
}) {
  const isNew = status === 'new';
  return (
    <>
      <StatusButtons status={status} onChange={onChange} />
      <div className="mt-4 grid">
        <div className={`col-start-1 row-start-1 ${isNew ? '' : 'invisible'}`} aria-hidden={!isNew}>
          <Lacks missing={missing} />
        </div>
        <p
          className={`col-start-1 row-start-1 text-sm font-medium text-muted ${isNew ? 'invisible' : ''}`}
          aria-hidden={isNew}
        >
          {status === 'passed' ? s.passedNote : s.studyingNote}
        </p>
      </div>
    </>
  );
}

export function CourseDetails({
  course,
  requires,
  opens,
  chain,
  mine,
  note,
  href,
  onSelect,
  onChange,
}: {
  course: CurriculumCourse;
  requires: readonly CurriculumCourse[];
  opens: readonly CurriculumCourse[];
  chain: { before: number; after: number };
  /** Null without «Mi avance». */
  mine: { status: CurriculumStatus; missing: readonly Missing[] } | null;
  note: string | null;
  href: string | null;
  onSelect: (id: string) => void;
  onChange: (to: CurriculumStatus) => void;
}) {
  return (
    <div>
      <p className="flex items-center gap-2 text-xs text-muted">
        <span aria-hidden="true" className={`size-2.5 rounded-full ${AREA_STRIPE[course.area]}`} />
        {areaName(course.area)}
      </p>
      <p className="mt-1 text-lg leading-snug font-semibold">{course.name}</p>
      <p className="mt-0.5 text-sm text-muted">
        {course.code ? `${course.code} · ` : ''}
        {s.facts(semesterName(course.semester), creditsText(course.credits))}
      </p>
      {mine ? <Mine status={mine.status} missing={mine.missing} onChange={onChange} /> : null}
      <CourseList title={s.requiresTitle} courses={requires} onSelect={onSelect} />
      {course.minCredits !== undefined ? (
        <p className="mt-1.5 text-sm text-muted">{s.minCredits(course.minCredits)}</p>
      ) : null}
      <CourseList title={s.opensTitle} courses={opens} onSelect={onSelect} />
      <p className="mt-4 text-xs text-muted">{s.chain(chain.before, chain.after)}</p>
      {note ? <p className="mt-2 text-xs text-muted">{note}</p> : null}
      {href ? (
        <Link to={href} className={`${button.base} ${button.secondary} mt-4 w-full`}>
          {s.open}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}
