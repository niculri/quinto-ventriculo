// A list of «Tus ramos» in «Opciones»: each course with what the student does with it, and a mark on those the last
// save moved here.

import type { ReactNode } from 'react';
import type { Catalog, CourseWithAssessments } from '@qv/schema';
import { Select } from '../../../shared/ui/Select';
import { card } from '../../../shared/ui/styles';
import type { CourseStatus } from '../model/myCourses';
import { courseStatusListStrings as s } from './strings/CourseStatusList.strings';
import { CourseIcon, courseChip } from '../../../shared/ui/CourseIcon';

const OPTIONS = [
  { value: 'studying', label: s.studying },
  { value: 'completed', label: s.completed },
  { value: 'out', label: s.out },
] as const satisfies readonly { value: CourseStatus; label: string }[];

export function CourseStatusList({
  title,
  catalog,
  courses,
  statusOf,
  passed,
  moved,
  onChange,
  empty = null,
}: {
  title: string;
  catalog: Catalog;
  courses: readonly CourseWithAssessments[];
  statusOf: (id: string) => CourseStatus;
  /** The courses already passed: one of them being studied says it is to go over it. */
  passed: ReadonlySet<string>;
  moved: ReadonlySet<string>;
  onChange: (id: string, status: CourseStatus) => void;
  empty?: ReactNode;
}) {
  const semesterName = new Map(catalog.semesters.map((sem) => [sem.number, sem.name]));
  return (
    <section aria-label={title} className={`${card} mt-6 px-4 py-2 sm:px-6`}>
      <h2 className="border-b border-border py-3 text-base font-semibold">{title}</h2>
      {courses.length ? null : empty}
      <ul className="divide-y divide-border">
        {courses.map((c) => (
          <li
            key={c.id}
            className={`-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 ${moved.has(c.id) ? 'bg-brand-soft' : ''}`}
          >
            <span
              className={`flex size-10 flex-none items-center justify-center rounded-lg ${courseChip(c.emoji)}`}
            >
              <CourseIcon emoji={c.emoji} className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold break-words">{c.name}</span>
              <span className="block text-sm text-muted">
                <span className="whitespace-nowrap">{semesterName.get(c.semester)}</span>
                {passed.has(c.id) && statusOf(c.id) === 'studying' ? (
                  <span className="whitespace-nowrap"> · {s.review}</span>
                ) : null}
                {moved.has(c.id) ? (
                  <>
                    {' '}
                    <span className="whitespace-nowrap font-medium text-brand">
                      {'· '}
                      {s.moved}
                    </span>
                  </>
                ) : null}
              </span>
            </span>
            <Select
              label={s.status(c.name)}
              value={statusOf(c.id)}
              options={OPTIONS}
              onChange={(v) => onChange(c.id, v)}
              className="w-36 flex-none"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
