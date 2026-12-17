// What «Tarjetas» looks at: the course, the assessment (or the whole course) and the unit (or the whole assessment).
import { Select } from '../../../../shared/ui/Select';
import type { QualityScope, ScopeChoice } from '../../model/cardQuality';
import { scopePickerStrings as s } from './strings/ScopePicker.strings';

export function ScopePicker({
  scope,
  onScope,
}: {
  scope: QualityScope;
  onScope: (choice: ScopeChoice) => void;
}) {
  const none = !scope.courses.length;
  return (
    <div className="mt-5 grid gap-2 sm:grid-cols-3">
      <Select
        label={s.course}
        value={scope.choice.course}
        options={scope.courses}
        onChange={(course) => onScope({ course, assessment: '', unit: '' })}
        disabled={none}
        placeholder={s.noCourse}
      />
      <Select
        label={s.assessment}
        value={scope.choice.assessment}
        options={scope.assessments}
        onChange={(assessment) => onScope({ ...scope.choice, assessment, unit: '' })}
        disabled={none}
      />
      <Select
        label={s.unit}
        value={scope.choice.unit}
        options={scope.units}
        onChange={(unit) => onScope({ ...scope.choice, unit })}
        disabled={!scope.choice.assessment}
      />
    </div>
  );
}
