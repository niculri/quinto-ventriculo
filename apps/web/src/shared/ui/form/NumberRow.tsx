// SPDX-License-Identifier: AGPL-3.0-or-later
// Portions derived from Anki (https://github.com/ankitects/anki), © Ankitects Pty Ltd and contributors,
// AGPL-3.0-or-later. Modified for El Quinto Ventrículo in 2026.
// Spanish texts from Anki's translations (BSD-3-Clause and public domain, as Anki's LICENSE says).

// A number in an options form, kept inside its range and rounded to its step when the field is left.
import { useId, useState } from 'react';
import { NumberField } from '../NumberField';
import { Revert, Row } from './Row';

export function NumberRow({
  label,
  value,
  range: [min, max],
  fallback,
  step = 1,
  unit,
  help,
  onChange,
}: {
  label: string;
  value: number;
  range: readonly [number, number];
  fallback: number;
  step?: number;
  unit?: string;
  help?: string;
  onChange: (v: number) => void;
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setText(String(value));
  }
  const commit = () => {
    const n = Number(text.replace(',', '.'));
    // v8 ignore next: a number field gives '' (0) or a valid number, never one that is not finite (jsdom, like browsers).
    const valid = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : value;
    const rounded = step < 1 ? Math.round(valid / step) * step : Math.round(valid);
    const fixed = Number(rounded.toFixed(4));
    setText(String(fixed));
    if (fixed !== value) onChange(fixed);
  };
  return (
    <Row label={label} id={id} help={help}>
      <NumberField
        id={id}
        label={label}
        value={text}
        min={min}
        max={max}
        step={step}
        inputMode={step < 1 ? 'decimal' : 'numeric'}
        className="w-16"
        onChange={setText}
        onCommit={commit}
        onStep={(next) => {
          setText(String(next));
          if (next !== value) onChange(next);
        }}
      />
      {unit ? <span className="w-8 text-sm text-muted">{unit}</span> : null}
      <Revert value={value} fallback={fallback} onChange={onChange} />
    </Row>
  );
}
