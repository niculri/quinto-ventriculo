// The frame of an assessment's «Apuntes», «Tests» and «Gymkana» pages: breadcrumbs, title and the course with the
// assessment.
import type { ReactNode } from 'react';
import type { AssessmentWithNotes, CourseWithAssessments, SemesterWithCourses } from '@qv/schema';
import { useTitle } from '../../../shared/hooks/useTitle';
import { paths } from '../../../shared/lib/paths';
import { page } from '../../../shared/ui/styles';
import { PageCrumbs } from '../../catalog/components/AdminMarks';
import { sectionFrameStrings as s } from './strings/SectionFrame.strings';

export function SectionFrame({
  semester,
  course,
  assessment,
  title,
  parent,
  children,
}: {
  semester: SemesterWithCourses;
  course: CourseWithAssessments;
  assessment: AssessmentWithNotes;
  title: string;
  /** The page this one is part of, as a crumb before it. */
  parent?: { label: string; to: string };
  children: ReactNode;
}) {
  useTitle(s.tabTitle(title, course.name, assessment.name));
  return (
    <div className={page}>
      <PageCrumbs
        thing={['assessment', assessment.id]}
        items={[
          { label: s.home, to: paths.home },
          { label: semester.name, to: paths.semester(semester.number) },
          { label: course.name, to: paths.course(course) },
          { label: assessment.name, to: paths.assessment(course, assessment.id) },
          ...(parent ? [parent] : []),
          { label: title },
        ]}
      />
      <h1 className="font-serif text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-muted">
        {course.name} · {assessment.name}
      </p>
      {children}
    </div>
  );
}
