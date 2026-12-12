// An assessment's new cards a day: the student's number, or the one the test's date computes, locked; its help keeps
// the room of the longest so nothing moves when the plan arrives.
import type { ReactNode } from 'react';
import { DEFAULT_NEW_PER_DAY } from '@qv/study';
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
            className="mt-0.5 text-xs text-muted"
          >
            {computed || kind === 'nothing-on' ? s.computedHelp(o.value) : manualHelp}
          </Reserved>
        </div>
        <input
          id={o.numberId}
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_NEW_PER_DAY}
          disabled={locked}
          placeholder="—"
          value={shownNumber}
          onChange={(e) => o.setText(e.target.value)}
          onBlur={() => !locked && o.commit()}
          onKeyDown={(e) => e.key === 'Enter' && !locked && o.commit()}
          className="w-20 flex-none rounded-lg border border-border bg-surface px-3 py-2 text-right text-sm tabular-nums disabled:bg-surface-2 disabled:text-muted"
        />
      </div>
      {note ? <p className="mt-2 text-xs text-muted">{note}</p> : null}
    </div>
  );
}
