// An assessment's new cards a day: the student's number, or the one the test's date computes, locked; its help keeps
// the room of the longest so nothing moves when the plan arrives.
import type { ReactNode } from 'react';
import { DEFAULT_NEW_PER_DAY } from '@qv/study';
import { NumberField } from '../../../shared/ui/NumberField';
import { Reserved } from '../../../shared/ui/Reserved';
import type { AssessmentOptionsState } from '../hooks/useAssessmentOptions';
import { MAX_NEW_PER_DAY } from '../model/assessmentOptions';
import { newPerDayFieldStrings as s } from './strings/NewPerDayField.strings';

export function NewPerDayField({ o, note }: { o: AssessmentOptionsState; note?: ReactNode }) {
  const { kind, computed, locked, shownNumber } = o.pace;
  const manualHelp = s.manualHelp(DEFAULT_NEW_PER_DAY);
  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <label htmlFor={o.numberId} className="text-sm font-medium">
            {s.newPerDay}
          </label>
          <Reserved
            longest={[manualHelp, s.computedHelp(MAX_NEW_PER_DAY)]}
            className="mt-0.5 text-meta text-muted"
          >
            {computed || kind === 'nothing-on' ? s.computedHelp(o.value) : manualHelp}
          </Reserved>
        </div>
        <NumberField
          id={o.numberId}
          label={s.newPerDay}
          min={0}
          max={MAX_NEW_PER_DAY}
          disabled={locked}
          placeholder="—"
          value={shownNumber}
          onChange={o.setText}
          onCommit={() => !locked && o.commit()}
          onStep={(next) => o.commit(String(next))}
        />
      </div>
      {note ? <p className="mt-2 text-meta text-muted">{note}</p> : null}
    </div>
  );
}
