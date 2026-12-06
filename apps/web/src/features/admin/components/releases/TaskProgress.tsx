// The progress of a publication or an undo of the atlas: a bar over every row it moves and the table it is on.
import type { ReleaseTask } from '@qv/schema';
import { progressLine, progressPercent } from '../../model/releaseTask';
import { taskProgressStrings as s } from './strings/TaskProgress.strings';

export function TaskProgress({ task }: { task: ReleaseTask }) {
  const percent = progressPercent(task);
  const line = progressLine(task);
  return (
    <div className="mt-3" data-testid="release-progress">
      <div
        role="progressbar"
        aria-label={s.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={line}
        className="h-2 overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className="h-full rounded-full bg-brand transition-[width]"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted tabular-nums">{line}</p>
    </div>
  );
}
