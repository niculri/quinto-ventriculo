// The period the dashboard's charts show, as two joined buttons.
import type { Range } from '../../model/dashboard';

export function RangeSwitch({
  label,
  value,
  names,
  onChange,
}: {
  label: string;
  value: Range;
  names: Record<Range, string>;
  onChange: (r: Range) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-xs"
    >
      {([30, 90] as const).map((r) => (
        <button
          key={r}
          type="button"
          aria-pressed={value === r}
          onClick={() => {
            onChange(r);
          }}
          className={`rounded-md px-3 py-1.5 font-medium ${value === r ? 'bg-brand-soft text-brand' : 'text-muted hover:text-ink'}`}
        >
          {names[r]}
        </button>
      ))}
    </div>
  );
}
