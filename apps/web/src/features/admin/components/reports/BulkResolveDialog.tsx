// Dialog to resolve many selected report groups at once with a shared status and optional note.
import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { RESOLUTION_NOTE_MAX, RESOLUTION_STATUSES } from '@qv/schema';
import type { ResolutionStatus } from '@qv/schema';
import { BlurredBackdrop, CloseX } from '../../../../shared/ui/Dialog';
import { Select } from '../../../../shared/ui/Select';
import { button } from '../../../../shared/ui/styles';
import type { ReportGroup } from '../../../reports/api/repository';
import { reportDialogsStrings } from './strings/ReportDialogs.strings';
import { bulkResolveDialogStrings as s } from './strings/BulkResolveDialog.strings';

interface BulkResolveDialogProps {
  groups: readonly ReportGroup[];
  busy: boolean;
  onConfirm: (status: ResolutionStatus, note: string | null) => void;
  onClose: () => void;
}

export function BulkResolveDialog({ groups, busy, onConfirm, onClose }: BulkResolveDialogProps) {
  const [status, setStatus] = useState<ResolutionStatus>('fixed');
  const [note, setNote] = useState('');
  const totalReports = groups.reduce((sum, g) => sum + g.reports.length, 0);
  return (
    <Dialog.Root open onOpenChange={() => (busy ? null : onClose())}>
      <Dialog.Portal>
        <BlurredBackdrop />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[10vh] left-1/2 z-50 max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-y-auto rounded-2xl border border-border bg-surface p-5 shadow-float"
        >
          <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="font-serif text-xl font-semibold">
              {s.title(groups.length)}
            </Dialog.Title>
            <CloseX disabled={busy} />
          </div>
          <p className="mt-1 text-sm text-muted">{s.summary(groups.length, totalReports)}</p>
          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) onConfirm(status, note.trim() || null);
            }}
          >
            <label htmlFor="bulk-resolve-status" className="text-sm font-medium">
              {reportDialogsStrings.dialog.decided}
            </label>
            <Select
              id="bulk-resolve-status"
              label={reportDialogsStrings.dialog.decided}
              value={status}
              options={RESOLUTION_STATUSES.map((st) => ({
                value: st,
                label: reportDialogsStrings.statuses[st],
              }))}
              onChange={setStatus}
              modal
              className="mt-1.5 w-full max-sm:text-base"
            />
            <label htmlFor="bulk-resolve-note" className="mt-4 block text-sm font-medium">
              {reportDialogsStrings.dialog.note}
            </label>
            <textarea
              id="bulk-resolve-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={RESOLUTION_NOTE_MAX}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-border bg-bg p-3 text-base text-ink sm:text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className={`${button.base} ${button.secondary}`}
              >
                {reportDialogsStrings.dialog.cancel}
              </button>
              <button type="submit" disabled={busy} className={`${button.base} ${button.primary}`}>
                {busy ? reportDialogsStrings.dialog.saving : s.submit(groups.length)}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
