// A course in «Tus ramos»: its icon, name and what material it has, as a card to its page.

import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import type { Catalog, CourseWithAssessments } from '@qv/schema';
import { paths } from '../../../shared/lib/paths';
import { linkCard } from '../../../shared/ui/styles';
import { ListMark } from '../../catalog/components/AdminMarks';
import { countDecks, countNotes, countTests, materialLabel } from '../../catalog/model/catalog';
import { CourseIcon, courseChip } from '../../../shared/ui/CourseIcon';

export function CourseCard({
  catalog,
  course,
}: {
  catalog: Catalog;
  course: CourseWithAssessments;
}) {
  const material = materialLabel(
    countNotes(course),
    countDecks(catalog, course.id),
    countTests(course),
  );
  return (
    <Link
      to={paths.course(course)}
      className={`${linkCard} group flex items-center gap-3 p-4 pr-12`}
    >
      <span
        className={`flex size-10 flex-none items-center justify-center rounded-lg ${courseChip(course.emoji)}`}
      >
        <CourseIcon emoji={course.emoji} className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">
          {course.name}
          <ListMark thing={['course', course.id]} />
        </span>
        <span className="block truncate text-sm text-muted">{material}</span>
      </span>
      <ArrowRight
        className="size-4 flex-none text-muted transition-colors group-hover:text-ink"
        aria-hidden="true"
      />
    </Link>
  );
}
