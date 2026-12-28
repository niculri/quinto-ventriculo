// Puts the course in «Estudiando», in the site's menu, or takes it out; whether it was passed in the curriculum stays.
import { Star } from 'lucide-react';
import { useStudiedCourses } from '../../home/hooks/useStudiedCourses';
import { button } from '../../../shared/ui/styles';
import { studyCourseButtonStrings as s } from './strings/StudyCourseButton.strings';

export function StudyCourseButton({ courseId }: { courseId: string }) {
  const studied = useStudiedCourses();
  const on = studied?.courses.some((c) => c.id === courseId) ?? false;
  const toggle = studied?.toggle;
  return (
    <button
      type="button"
      disabled={!toggle}
      onClick={() => toggle?.(courseId)}
      title={on ? s.takeOut : s.add}
      className={`${button.base} ${button.small} min-w-44`}
    >
      <Star className={`size-4 ${on ? 'fill-current text-brand' : ''}`} aria-hidden="true" />
      {on ? s.studying : s.study}
    </button>
  );
}
