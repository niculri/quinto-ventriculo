// A semester's or a year's button («✓ Pasado», «Cursando», «✓ Pasé el año»): empty when none of its courses are in
// that status, filled up to how many are when only some, and solid when all are (a touch then puts them back to new).
import type { ReactNode } from 'react';
import { groupPressed } from '../model/status';
import type { GroupState } from '../model/status';

type Tone = 'passed' | 'studying';

const BASE =
  'rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-colors hover:brightness-95';
const LOOK = {
  none: 'border-border bg-surface text-muted hover:bg-surface-2 hover:text-ink',
  passed: { some: 'border-ok text-ink', all: 'border-ok bg-ok text-bg' },
  studying: { some: 'border-studying text-ink', all: 'border-studying bg-studying text-bg' },
} as const;
const SOFT = {
  passed: 'var(--ok-b)',
  studying: 'color-mix(in srgb, var(--studying) 22%, transparent)',
} as const;

export function GroupButton({
  tone,
  state,
  label,
  onClick,
  children,
}: {
  tone: Tone;
  /** Null without «Mi avance» (the button is then invisible). */
  state: GroupState | null;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  const pressed = state ? groupPressed(state) : false;
  const look = pressed === false ? LOOK.none : LOOK[tone][pressed === true ? 'all' : 'some'];
  // The part already in that status fills the button from the left: «medio lleno», without changing its width.
  const filled = pressed === 'mixed' ? (state!.done / state!.total) * 100 : 0;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={`${BASE} ${look}`}
      style={
        filled
          ? {
              background: `linear-gradient(to right, ${SOFT[tone]} ${String(filled)}%, var(--surface) ${String(filled)}%)`,
            }
          : undefined
      }
      onClick={onClick}
    >
      <span aria-hidden="true">{children}</span>
      <span className="sr-only">{label}</span>
    </button>
  );
}
