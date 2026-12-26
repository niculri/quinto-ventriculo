// The popup to publish some pieces at once, telling the students or not.
import { useState } from 'react';
import { AnnouncementDraft } from '@qv/schema';
import type { WaitingPiece } from '@qv/schema/http';
import { Switch } from '../../../../shared/ui/Switch';
import { usePlaceNames, usePublishPieces } from '../../hooks/usePieces';
import { failureOf } from '../../model/pieces';
import { refused } from '../../model/releases';
import { piecesStrings } from '../../model/strings/pieces.strings';
import { AnnouncementFields } from '../announcements/AnnouncementFields';
import { ConfirmDialog } from '../releases/ConfirmDialog';
import { publishDialogStrings } from './strings/PublishDialog.strings';

const s = publishDialogStrings;

export function PublishDialog({
  pieces,
  onClose,
  onDone,
}: {
  pieces: WaitingPiece[];
  onClose: () => void;
  onDone: () => void;
}) {
  const publish = usePublishPieces();
  const { courseName } = usePlaceNames();
  const [tell, setTell] = useState(false);
  const [draft, setDraft] = useState<AnnouncementDraft>(() => {
    const courses = [...new Set(pieces.flatMap((p) => p.courseId ?? []))].map(courseName);
    const place = new Intl.ListFormat('es-CL').format(courses);
    return { kind: 'new', title: place && s.newsTitle(place), body: '', items: [] };
  });
  const news = AnnouncementDraft.pick({ title: true, body: true }).safeParse(draft);
  const items = pieces.map((p) => ({ id: p.id, from: p.live, to: p.version }));
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={s.title(pieces.length)}
      confirm={s.confirm}
      busy={publish.isPending}
      busyLabel={s.busy}
      error={publish.isError ? failureOf(publish.error, pieces, s.failed) : null}
      confirmDisabled={refused(publish.error) || (tell && !news.success)}
      onConfirm={() =>
        publish.mutate(
          { items, ...(tell && news.success ? { news: news.data } : {}) },
          { onSuccess: onDone },
        )
      }
      form={
        <div className="mt-4 border-t border-border pt-4">
          <div className="relative isolate flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{s.tell}</p>
              <p className="mt-0.5 text-xs text-muted">{s.tellHelp}</p>
            </div>
            <Switch
              label={s.tell}
              checked={tell}
              wholeRow
              disabled={publish.isPending}
              onChange={setTell}
            />
          </div>
          <div className="mt-3">
            <AnnouncementFields
              draft={draft}
              onChange={setDraft}
              disabled={!tell || publish.isPending}
            />
          </div>
        </div>
      }
    >
      <ul className="max-h-48 space-y-1.5 overflow-y-auto">
        {pieces.map((p) => (
          <li key={p.id} className="flex gap-3">
            <span className="w-17 flex-none text-xs leading-5 font-medium">
              {piecesStrings.kind[p.kind]}
            </span>
            <span className="min-w-0 break-words text-ink">{p.title}</span>
          </li>
        ))}
      </ul>
    </ConfirmDialog>
  );
}
