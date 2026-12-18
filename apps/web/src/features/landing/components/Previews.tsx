// Small drawings of the site for the landing page, made with its own tokens and made-up labels: the repository is
// public, so no real material and no images.
import type { ReactNode } from 'react';
import { Check, ChevronDown, Flame, Folder, MapPin, Search, X } from 'lucide-react';
import { previewsStrings as s } from './strings/Previews.strings';

/** 12 px corners, 8 px padding and a 1 px border: what sits inside keeps 4 px corners. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="flex h-40 w-full flex-col overflow-hidden rounded-xl border border-border bg-surface p-2 text-xs text-muted shadow-soft select-none"
    >
      {children}
    </div>
  );
}

/** A line of text, drawn as a bar. */
function Line({ width, className = 'bg-border' }: { width: string; className?: string }) {
  return <span className={`block h-1.5 rounded-full ${className}`} style={{ width }} />;
}

export function NotesPreview() {
  return (
    <Frame>
      <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
        <span className="truncate">{s.notes.crumb}</span>
        <span className="flex h-6 items-center gap-1 rounded-sm border border-border px-1.5">
          <Search className="size-3" />
          {s.notes.search}
        </span>
      </div>
      <span className="mt-2 px-1.5 font-serif text-base font-semibold text-ink">
        {s.notes.title}
      </span>
      <div className="mt-2.5 space-y-2 px-1.5">
        <Line width="100%" />
        <span className="flex gap-1.5">
          <Line width="34%" />
          <Line width="22%" className="bg-[var(--highlight)]" />
          <Line width="36%" />
        </span>
        <Line width="88%" />
        <Line width="64%" />
      </div>
    </Frame>
  );
}

const COUNTS = ['text-state-new', 'text-state-learn', 'text-state-review'] as const;

export function CardsPreview() {
  return (
    <Frame>
      <div className="flex justify-center gap-2 pt-1 font-semibold tabular-nums">
        {s.cards.counts.map((n, i) => (
          <span key={COUNTS[i]} className={COUNTS[i]}>
            {n}
          </span>
        ))}
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-2">
        <Line width="70%" className="bg-border-strong" />
        <Line width="46%" className="bg-border-strong" />
      </div>
      <span className="flex h-8 items-center justify-center rounded-sm bg-brand font-medium text-on-brand">
        {s.cards.show}
      </span>
    </Frame>
  );
}

const ANSWERS = [
  { tone: 'border-border', icon: null, width: '48%' },
  { tone: 'border-[var(--mal-l)] bg-[var(--mal-b)] text-[var(--mal)]', icon: X, width: '62%' },
  { tone: 'border-[var(--ok-l)] bg-[var(--ok-b)] text-[var(--ok)]', icon: Check, width: '40%' },
] as const;

export function TestsPreview() {
  return (
    <Frame>
      <div className="space-y-2 px-1.5 pt-1.5 pb-3">
        <Line width="92%" className="bg-border-strong" />
        <Line width="58%" className="bg-border-strong" />
      </div>
      <div className="space-y-1.5">
        {ANSWERS.map(({ tone, icon: Icon, width }, i) => (
          <span
            key={s.tests.letters[i]}
            className={`flex h-7 items-center gap-2 rounded-sm border px-2 ${tone}`}
          >
            <span className="w-3 font-semibold">{s.tests.letters[i]}</span>
            <Line width={width} className="bg-current opacity-30" />
            {Icon ? <Icon className="ml-auto size-3.5" /> : null}
          </span>
        ))}
      </div>
    </Frame>
  );
}

export function GymkanaPreview() {
  return (
    <Frame>
      <div className="relative flex-1 overflow-hidden rounded-sm bg-surface-2">
        <svg viewBox="0 0 200 80" className="absolute inset-0 size-full" preserveAspectRatio="none">
          <path
            d="M-10 60 C30 20 70 70 110 38 C140 14 170 30 210 12 L210 90 L-10 90 Z"
            fill="var(--brand-soft)"
          />
          <path
            d="M-10 72 C40 50 80 84 130 60 C160 46 185 58 210 50"
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="1.5"
          />
        </svg>
        <MapPin className="absolute top-[22%] left-[52%] size-5 fill-accent text-surface" />
      </div>
      <span className="mt-2 flex h-8 items-center rounded-sm border border-border px-2">
        {s.gymkana.answer}
        <span className="ml-0.5 h-3.5 w-px bg-ink" />
      </span>
    </Frame>
  );
}

type Level = 0 | 1 | 2 | 3 | 4;

/** Three weeks of studied days, from none (0) to many (4). */
const DAYS = (
  [
    0, 2, 1, 3, 0, 2, 4, 1, 3, 4, 2, 0, 3, 2, 4, 3, 2, 4, 3, 1, 4,
  ] as const satisfies readonly Level[]
).map((level, day) => ({ day, level }));
const MIX: Record<Exclude<Level, 0>, string> = { 1: '30%', 2: '55%', 3: '78%', 4: '100%' };
const shade = (level: Level) =>
  level === 0
    ? 'var(--surface-2)'
    : `color-mix(in oklab, var(--heat) ${MIX[level]}, var(--brand-soft))`;

export function StatsPreview() {
  return (
    <Frame>
      <span className="flex items-center gap-1.5 px-1.5 pt-1 font-medium text-ink">
        <Flame className="size-3.5 text-accent" />
        {s.stats.streak}
      </span>
      <div className="mt-auto grid grid-cols-7 gap-1 self-start px-1.5">
        {DAYS.map(({ day, level }) => (
          <span key={day} className="size-5 rounded-sm" style={{ background: shade(level) }} />
        ))}
      </div>
      <span className="mt-auto px-1.5 pb-0.5">{s.stats.weeks}</span>
    </Frame>
  );
}

export function CareerPreview() {
  const row = 'flex h-7 items-center gap-1.5 rounded-sm px-1.5';
  return (
    <Frame>
      <span className={`${row} text-ink`}>
        <ChevronDown className="size-3.5" />
        {s.career.semester}
      </span>
      <span className={`${row} pl-5 text-ink`}>
        <ChevronDown className="size-3.5" />
        {s.career.course}
      </span>
      <span className={`${row} bg-brand-soft pl-9 font-medium text-brand`}>
        <Folder className="size-3.5" />
        {s.career.assessment}
      </span>
      <span className="mt-auto flex gap-1.5 pl-9">
        {s.career.parts.map((part) => (
          <span key={part} className="flex h-6 items-center rounded-sm border border-border px-1.5">
            {part}
          </span>
        ))}
      </span>
    </Frame>
  );
}
