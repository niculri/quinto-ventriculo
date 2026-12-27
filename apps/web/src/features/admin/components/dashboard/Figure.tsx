// A figure inside a panel: its name on top, small.
export function Figure({
  label,
  value,
  tone = '',
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="truncate text-xs text-muted">{label}</p>
      <p className={`truncate text-xl font-semibold tabular-nums ${tone || 'text-ink'}`}>{value}</p>
    </div>
  );
}
