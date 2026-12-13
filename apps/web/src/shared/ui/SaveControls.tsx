// «Guardar» with its status («Sin guardar» / «Guardado»), at the top of an options page.
import { Check, CircleDot } from 'lucide-react';
import { saveControlsStrings as s } from './strings/SaveControls.strings';
import { button } from './styles';

/**
 * Without changes it does nothing but keeps its color: the status beside it already says there is nothing to save,
 * and a faded button read as an error.
 */
const SAVE_BUTTON = button.base.replace('disabled:opacity-50', 'disabled:cursor-default');

export function SaveControls({
  dirty,
  saved,
  saving,
  onSave,
}: {
  dirty: boolean;
  saved: boolean;
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <span role="status" className="inline-flex w-24 justify-end text-xs font-medium">
        {dirty ? (
          <span className="inline-flex items-center gap-1 text-state-learn">
            <CircleDot className="size-3.5" aria-hidden="true" /> {s.unsaved}
          </span>
        ) : saved ? (
          <span className="inline-flex items-center gap-1 text-muted">
            <Check className="size-3.5" aria-hidden="true" /> {s.saved}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        onClick={onSave}
        disabled={saving || !dirty}
        className={`${SAVE_BUTTON} ${button.primary}`}
      >
        {s.save}
      </button>
    </div>
  );
}
