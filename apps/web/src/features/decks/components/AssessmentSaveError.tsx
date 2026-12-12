// Why an assessment's options were not saved: the site still being updated for the priorities or the regions and
// sources, or anything else.
import { FacetsUnavailableError, PrioritiesUnavailableError } from '../../progress/api/repository';
import { assessmentSaveErrorStrings as s } from './strings/AssessmentSaveError.strings';

export function AssessmentSaveError({
  error,
  className,
}: {
  error: Error | null;
  className: string;
}) {
  if (!error) return null;
  return (
    <p role="alert" className={`${className} text-state-learn`}>
      {error instanceof PrioritiesUnavailableError
        ? s.prioritiesUnavailable
        : error instanceof FacetsUnavailableError
          ? s.facetsUnavailable
          : s.failed}
    </p>
  );
}
