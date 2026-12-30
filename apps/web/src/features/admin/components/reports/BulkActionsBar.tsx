// Floating bulk triage bar shown at the bottom of the screen when one or more open report groups are selected.
import { Check, MessageSquareText, X, XCircle } from 'lucide-react';
import { button } from '../../../../shared/ui/styles';
import type { ReportGroup } from '../../../reports/api/repository';
import { chatText } from '../../../reports/model/labels';
import { CopyButton } from './CopyButton';
import { bulkActionsBarStrings as s } from './strings/BulkActionsBar.strings';

interface BulkActionsBarProps {
  selected: readonly ReportGroup[];
  busy: boolean;
  onMarkFixed: () => void;
  onMarkNotError: () => void;
  onOpenDialog: () => void;
  onClear: () => void;
}

export function BulkActionsBar({
  selected,
  busy,
  onMarkFixed,
  onMarkNotError,
  onOpenDialog,
  onClear,
}: BulkActionsBarProps) {
  if (!selected.length) return null;
  return (
    <div
      role="region"
      aria-label={s.region}
      className="fixed inset-x-0 bottom-3 z-30 flex justify-center px-3 pb-[env(safe-area-inset-bottom)] sm:bottom-4"
    >
      <div className="flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-border-strong bg-surface/95 px-3.5 py-2.5 shadow-float backdrop-blur-md">
        <span className="text-sm font-semibold tabular-nums text-ink">
          {s.selected(selected.length)}
        </span>
        <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />
        <button
          type="button"
          disabled={busy}
          onClick={onMarkFixed}
          className={`${button.base} ${button.primary} px-3 py-1.5`}
        >
          <Check className="size-4" aria-hidden="true" />
          {busy ? s.saving : s.markFixed}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onMarkNotError}
          className={`${button.base} ${button.secondary} px-3 py-1.5`}
        >
          <XCircle className="size-4" aria-hidden="true" />
          {s.markNotError}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onOpenDialog}
          className={`${button.base} ${button.secondary} px-3 py-1.5`}
        >
          <MessageSquareText className="size-4" aria-hidden="true" />
          {s.resolveWithNote}
        </button>
        <CopyButton text={chatText(selected)} label={s.copySelected} />
        <button
          type="button"
          disabled={busy}
          onClick={onClear}
          aria-label={s.clear}
          title={s.clear}
          className={`${button.base} ${button.ghost} p-1.5`}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
