// A publication or an undo of the atlas left half done (the tab closed, the connection fell, the tables changed): it
// is continued or discarded, each from its own popup, before anything else is published.
import { useState } from 'react';
import type { ReleaseTask } from '@qv/schema';
import { formatDateTime } from '../../../../shared/lib/dates';
import { button, card } from '../../../../shared/ui/styles';
import { useReleaseOverview } from '../../hooks/useReleases';
import { useHalfDoneTask, useReleaseRunning } from '../../hooks/useReleaseChanges';
import { failure } from '../../model/releases';
import { halfDoneTaskStrings as s } from './strings/HalfDoneTask.strings';
import { ConfirmDialog } from './ConfirmDialog';
import { TaskProgress } from './TaskProgress';

export function HalfDoneTask() {
  const task = useReleaseOverview(true).data?.task ?? null;
  const running = useReleaseRunning();
  if (!task || running) return null;
  return <Task task={task} />;
}

function Task({ task }: { task: ReleaseTask }) {
  const { proceed, discard } = useHalfDoneTask();
  const [open, setOpen] = useState<'proceed' | 'discard' | null>(null);
  const action = open === 'discard' ? discard : proceed;
  const what = s.kind[task.kind];
  // An undo of the task already under way can only be taken to the end.
  const discarding = task.stage === 'discarding';
  // (the popup only asks to close: it opens from the buttons)
  const close = () => {
    setOpen(null);
    proceed.reset();
    discard.reset();
  };
  return (
    <section
      aria-labelledby="half-done"
      className={`${card} mt-4 border-[#c2410c]/40 p-4 sm:p-5`}
      data-testid="release-half-done"
    >
      <h3 id="half-done" className="font-semibold">
        {discarding ? s.titleDiscarding(what) : s.title(what)}
      </h3>
      <p className="mt-1 text-sm text-muted">
        <span className="text-ink">{s.head(task.releaseId, task.title)}</span>{' '}
        {s.started(formatDateTime(task.startedAt), task.startedBy)}
      </p>
      <p className="mt-1 text-sm text-muted">{s.hidden}</p>
      <TaskProgress task={task} />
      <div className="mt-4 flex flex-wrap gap-2">
        {discarding ? null : (
          <button
            type="button"
            className={`${button.base} ${button.primary}`}
            onClick={() => setOpen('proceed')}
          >
            {s.proceed.button}
          </button>
        )}
        <button
          type="button"
          className={`${button.base} ${button.secondary}`}
          onClick={() => setOpen('discard')}
        >
          {s.discard.button}
        </button>
      </div>
      <ConfirmDialog
        open={open !== null}
        onOpenChange={close}
        title={open === 'discard' ? s.discard.title(what) : s.proceed.title(what)}
        confirm={open === 'discard' ? s.discard.button : s.proceed.button}
        busy={action.isPending}
        busyLabel={open === 'discard' ? s.discard.busy : s.proceed.busy}
        error={action.isError ? failure(action.error, s.failed) : null}
        onConfirm={() => action.mutate(task, { onSuccess: close })}
        progress={action.isPending ? <TaskProgress task={task} /> : null}
      >
        <p className="font-medium text-ink">{s.head(task.releaseId, task.title)}</p>
        {open === 'discard' ? (
          <p>{s.discard.text[task.kind]}</p>
        ) : (
          <p>{s.proceed.text[task.kind]}</p>
        )}
      </ConfirmDialog>
    </section>
  );
}
