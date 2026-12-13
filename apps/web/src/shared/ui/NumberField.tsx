// The site's number field: the number between a − and a + button, as tall and round as a Select, instead of the
// spin box each browser draws. The text is the caller's: it decides when a typed number counts (`onCommit`).
import { Minus, Plus } from 'lucide-react';
import { numberFieldStrings as s } from './strings/NumberField.strings';

const STEP_BUTTON =
  'flex w-8 flex-none items-center justify-center text-muted transition-colors outline-none hover:bg-surface-2 hover:text-ink focus-visible:bg-surface-2 focus-visible:text-ink focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-40';

/** The number the buttons start from: what is typed, or the nearest end of the range while it is not a number. */
function parsed(text: string, min: number): number {
  const n = Number(text.replace(',', '.'));
  return text.trim() && Number.isFinite(n) ? n : min;
}

export function NumberField({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  disabled = false,
  placeholder,
  inputMode = 'numeric',
  className = 'w-12',
  onChange,
  onCommit,
  onStep,
}: {
  id?: string | undefined;
  /** Its name, also in the buttons' («Sumar 1 (…)»). */
  label?: string | undefined;
  value: string;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  placeholder?: string | undefined;
  inputMode?: 'numeric' | 'decimal';
  /** The input's width. */
  className?: string;
  onChange: (text: string) => void;
  onCommit: () => void;
  /** A button was pressed: the number it leads to, already inside the range. */
  onStep: (next: number) => void;
}) {
  const current = parsed(value, min);
  const stepTo = (delta: number) => {
    const next = Number(Math.min(max, Math.max(min, current + delta)).toFixed(4));
    onStep(next);
  };
  return (
    <span
      className={`inline-flex h-[2.375rem] flex-none overflow-hidden rounded-lg border border-border bg-surface text-ink transition-colors focus-within:border-brand ${disabled ? 'bg-surface-2 text-muted' : 'hover:border-border-strong'}`}
    >
      <button
        type="button"
        aria-label={s.less(step, label)}
        disabled={disabled || current <= min}
        // The field keeps its focus (and does not commit what is typed before the step adds to it).
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => stepTo(-step)}
        className={`${STEP_BUTTON} border-r border-border`}
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <input
        id={id}
        type="number"
        aria-label={label}
        inputMode={inputMode}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onCommit}
        onKeyDown={(e) => e.key === 'Enter' && onCommit()}
        className={`${className} [appearance:textfield] bg-transparent px-1 text-center text-sm tabular-nums outline-none disabled:text-muted [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
      />
      <button
        type="button"
        aria-label={s.more(step, label)}
        disabled={disabled || current >= max}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => stepTo(step)}
        className={`${STEP_BUTTON} border-l border-border`}
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </span>
  );
}
