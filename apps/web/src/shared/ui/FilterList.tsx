// One kind of filter of a round (regions, sources, groups of a test, weeks): each value with how many it adds and
// a switch. The number is what the switch adds with the other filters as chosen, beside all it has.
import type { ReactNode } from 'react';
import { Switch } from './Switch';

export interface FilterOption<T> {
  value: T;
  label: ReactNode;
  /** The switch's name, as text. */
  name: string;
  /** A second line under the label. */
  hint?: ReactNode;
  /** What it adds with the other filters as chosen. */
  count: number;
  /** All it has. */
  total: number;
}

export function FilterList<T>({
  title,
  options,
  chosen,
  countLabel,
  onChange,
  countUnder = false,
  className = 'mt-6',
}: {
  title: string;
  options: readonly FilterOption<T>[];
  chosen: readonly T[];
  /** «4 de 6 estaciones», «12 de 44 preguntas». */
  countLabel: (count: number, total: number) => string;
  onChange: (chosen: T[]) => void;
  /** On a phone, the number under the label: long labels keep the row's width, and a new number moves nothing. */
  countUnder?: boolean;
  className?: string;
}) {
  return (
    <fieldset className={className}>
      <legend className="float-left w-full text-sm font-medium">{title}</legend>
      <ul className="clear-both divide-y divide-border pt-1 text-sm">
        {options.map((o) => (
          <li key={String(o.value)}>
            <label className="flex cursor-pointer items-center gap-4 py-2.5">
              <span className="min-w-0 flex-1 break-words">
                {o.label}
                {o.hint ? <span className="block text-xs text-muted">{o.hint}</span> : null}
                {countUnder ? (
                  <span className="block text-xs text-muted tabular-nums sm:hidden">
                    {countLabel(o.count, o.total)}
                  </span>
                ) : null}
              </span>
              <span
                className={`flex-none text-muted tabular-nums ${countUnder ? 'hidden sm:block' : ''}`}
              >
                {countLabel(o.count, o.total)}
              </span>
              <Switch
                label={o.name}
                checked={chosen.includes(o.value)}
                onChange={(on) =>
                  onChange(
                    options
                      .map((x) => x.value)
                      .filter((v) => (v === o.value ? on : chosen.includes(v))),
                  )
                }
              />
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
