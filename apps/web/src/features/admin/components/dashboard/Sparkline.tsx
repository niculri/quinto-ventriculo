// A small line of a figure's last days, under a key figure: only its shape, without axes.

export function Sparkline({
  values,
  color = 'var(--brand)',
}: {
  values: readonly number[];
  color?: string;
}) {
  if (values.length < 2) return <div className="h-8" />;
  const top = Math.max(1, ...values);
  const step = 100 / (values.length - 1);
  const points = values
    .map((v, i) => `${String(i * step)},${String(30 - (v / top) * 28)}`)
    .join(' ');
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true" className="h-8 w-full">
      <polygon points={`0,32 ${points} 100,32`} fill={color} opacity="0.12" />
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
