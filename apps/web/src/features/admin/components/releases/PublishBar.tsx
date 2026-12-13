// «Publicar», enabled when the review list is ready, and its popup with what the draft brings.
import { useState } from 'react';
import { announcementDraft, releaseTitle } from '@qv/release-review';
import type { ReviewList } from '@qv/release-review';
import { AnnouncementDraft } from '@qv/schema';
import type { ReleaseOverview } from '@qv/schema';
import { Switch } from '../../../../shared/ui/Switch';
import { AnnouncementFields } from '../announcements/AnnouncementFields';
import { Reserved } from '../../../../shared/ui/Reserved';
import { button } from '../../../../shared/ui/styles';
import { useIndexLines } from '../../hooks/useIndexLines';
import { usePublishRelease } from '../../hooks/useReleaseChanges';
import { failure, releaseLines } from '../../model/releases';
import { publishBarStrings as s } from './strings/PublishBar.strings';
import { ConfirmDialog } from './ConfirmDialog';
import { TaskProgress } from './TaskProgress';

/**
 * The importer's announcement if there is one, else the automatic one. It starts on when there is somebody to tell it
 * to and something to tell: the importer's text, or what the automatic one found (only format changed: no text).
 */
function proposal(o: ReleaseOverview) {
  const draft = announcementDraft(o.summary, o.suggestedAnnouncement);
  const tells = o.suggestedAnnouncement !== null || draft.body !== '';
  return { draft, on: draft.items.length > 0 && tells };
}

export function PublishBar({
  review,
  overview,
}: {
  review: ReviewList;
  overview: ReleaseOverview;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => proposal(overview).draft);
  const [announce, setAnnounce] = useState(() => proposal(overview).on);
  const publish = usePublishRelease();
  const close = (o: boolean) => {
    setOpen(o);
    if (o) {
      const proposed = proposal(overview);
      setDraft(proposed.draft);
      setAnnounce(proposed.on);
    } else publish.reset();
  };
  const valid = AnnouncementDraft.safeParse(draft);
  // A task found half done goes first: it is continued or discarded above.
  const halfDone = overview.task !== null && !publish.isPending;
  const announcement = announce && valid.success ? valid.data : null;
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
      <button
        type="button"
        className={`${button.base} ${button.primary}`}
        disabled={!review.ready || halfDone}
        onClick={() => close(true)}
      >
        {s.publish.button}
      </button>
      <Reserved longest={s.publish.notReady} className="min-w-0 flex-1 text-sm text-muted">
        <p>{halfDone ? s.publish.halfDone : review.ready ? s.publish.ready : s.publish.notReady}</p>
      </Reserved>
      <ConfirmDialog
        open={open}
        onOpenChange={close}
        title={s.publish.title}
        confirm={s.publish.button}
        busy={publish.isPending}
        busyLabel={s.publish.busy}
        error={publish.isError ? failure(publish.error, s.publish.failed) : null}
        confirmDisabled={announce && !valid.success}
        progress={
          publish.isPending && overview.task?.total ? <TaskProgress task={overview.task} /> : null
        }
        onConfirm={() =>
          publish.mutate({ overview, review, announcement }, { onSuccess: () => close(false) })
        }
        form={
          <div className="mt-4 border-t border-border pt-4">
            <div className="relative isolate flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{s.announce.label}</p>
                <p className="mt-0.5 text-xs text-muted">{s.announce.help}</p>
              </div>
              <Switch
                label={s.announce.label}
                checked={announce}
                wholeRow
                disabled={publish.isPending || !draft.items.length}
                onChange={setAnnounce}
              />
            </div>
            <div className="mt-3">
              <AnnouncementFields
                draft={draft}
                onChange={setDraft}
                disabled={!announce || publish.isPending}
                withKind
              />
            </div>
          </div>
        }
      >
        <PublishSummary review={review} overview={overview} />
      </ConfirmDialog>
    </div>
  );
}

/** What the popup says the draft brings, before the announcement. */
function PublishSummary({ review, overview }: { review: ReviewList; overview: ReleaseOverview }) {
  const indexLines = useIndexLines(overview);
  const warnings = review.checks.filter((c) => c.severity === 'warn' && c.items.length).length;
  const p = overview.plates;
  const movesAtlas = p.added + p.changed + p.removed + p.books > 0;
  return (
    <>
      <p className="font-medium text-ink">{releaseTitle(overview.summary)}</p>
      <ul className="list-disc space-y-1 pl-5">
        {releaseLines(overview.summary, indexLines).map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      {warnings ? <p>{s.publish.warnings(warnings)}</p> : null}
      {movesAtlas ? <p>{s.publish.atlas}</p> : null}
      <p>{s.publish.students}</p>
    </>
  );
}
