// Why an assessment's options were not saved.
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
      {s.failed}
    </p>
  );
}
