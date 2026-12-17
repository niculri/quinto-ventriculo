// The parts of a page of results, for a test and the gymkana: the figures, the bars of a key (a group, a week, a
// region), the ones missed most (with a round of just them) and the rounds, the latest first.
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { PastRound } from '@qv/schema/user';
import { formatDateTime } from '../../../shared/lib/dates';
import { boxPad, button, card } from '../../../shared/ui/styles';
import { resultsPartsStrings as s } from './strings/ResultsParts.strings';

const ROUNDS_SHOWN = 10;

export function ResultsFigures({
  label,
  items,
  note = null,
}: {
  label: string;
  items: readonly (readonly [string, ReactNode])[];
  /** What the figures count when only part of the history was read. */
  note?: ReactNode;
}) {
  return (
    <section aria-label={label} className={`${card} ${boxPad}`}>
      <dl className="grid grid-cols-3 gap-3">
        {items.map(([name, value]) => (
          // The figures on one line, also when a label takes two on a phone.
          <div key={name} className="flex min-w-0 flex-col">
            <dt className="text-xs text-muted">{name}</dt>
            <dd className="mt-auto pt-0.5 font-serif text-2xl font-semibold tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {note ? <p className="mt-3 text-xs text-muted">{note}</p> : null}
    </section>
  );
}

export interface TallyRowData {
  key: string;
  label: ReactNode;
  /** The bar's width, 0 to 100; null draws it empty. */
  share: number | null;
  text: string;
}

// The same columns in every row, so the bars line up; the wide one fits «14 de 20 · entre 48 y 85 %».
const COLUMNS = {
  narrow: 'sm:grid-cols-[minmax(0,12rem)_1fr_7.5rem]',
  wide: 'sm:grid-cols-[minmax(0,12rem)_1fr_11.5rem]',
};

function TallyRow({ row, wide }: { row: TallyRowData; wide: boolean }) {
  return (
    <li
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2.5 ${COLUMNS[wide ? 'wide' : 'narrow']}`}
    >
      <span className="min-w-0 break-words">{row.label}</span>
      <span className="col-span-2 row-start-2 h-2 overflow-hidden rounded-full bg-surface-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        <span
          className="block h-full rounded-full bg-brand"
          style={{ width: `${row.share ?? 0}%` }}
        />
      </span>
      <span className="text-right text-muted tabular-nums">{row.text}</span>
    </li>
  );
}

export function TallyList({
  title,
  rows,
  wide = false,
}: {
  title: string;
  rows: readonly TallyRowData[];
  wide?: boolean;
}) {
  return (
    <section className="mt-6">
      <h2 className="text-sm font-medium">{title}</h2>
      <ul className="divide-y divide-border text-sm">
        {rows.map((r) => (
          <TallyRow key={r.key} row={r} wide={wide} />
        ))}
      </ul>
    </section>
  );
}

export interface HardItem {
  key: string;
  label: ReactNode;
  hint?: ReactNode;
  answered: number;
  wrong: number;
}

export function Hardest({
  items,
  practice,
  replacing,
  onPractice,
}: {
  items: readonly HardItem[];
  /** The button's text, for a round of just these. */
  practice: string;
  replacing: boolean;
  onPractice: (keys: string[]) => void;
}) {
  return (
    <section className="mt-6">
      <h2 className="text-sm font-medium">{s.hardest}</h2>
      <ol className="divide-y divide-border text-sm">
        {items.map((h) => (
          <li key={h.key} className="flex items-baseline gap-4 py-2.5">
            <span className="min-w-0 flex-1 break-words">
              {h.label}
              {h.hint ? <span className="block text-xs text-muted">{h.hint}</span> : null}
            </span>
            <span className="flex-none text-muted tabular-nums">
              {s.missed(h.wrong, h.answered)}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onPractice(items.map((h) => h.key))}
          className={`${button.base} ${button.secondary}`}
        >
          {practice}
        </button>
        {replacing ? <span className="text-sm text-muted">{s.replaces}</span> : null}
      </div>
    </section>
  );
}

function RoundRow({ round, detail }: { round: PastRound; detail: string | null }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
      <span className="tabular-nums">
        {formatDateTime(round.startedAt)}
        {detail ? <span className="block text-xs text-muted">{detail}</span> : null}
      </span>
      <span className="text-muted tabular-nums">
        {s.roundScore(round.correct, round.answered)}
        {' · '}
        {round.status === 'finished'
          ? s.finishedRound
          : s.halfDone(round.answered, round.questionCount)}
      </span>
    </li>
  );
}

export function RoundList({
  rounds,
  detail,
}: {
  rounds: readonly PastRound[];
  /** A line under each round's date (where it was started from). */
  detail?: (round: PastRound) => string;
}) {
  const [shown, setShown] = useState(ROUNDS_SHOWN);
  return (
    <section className="mt-6">
      <h2 className="text-sm font-medium">{s.rounds}</h2>
      <ol className="divide-y divide-border text-sm">
        {rounds.slice(0, shown).map((r) => (
          <RoundRow key={r.id} round={r} detail={detail ? detail(r) : null} />
        ))}
      </ol>
      {rounds.length > shown ? (
        <button
          type="button"
          onClick={() => setShown((n) => n + ROUNDS_SHOWN)}
          className={`${button.base} ${button.ghost} mt-2`}
        >
          {s.more}
        </button>
      ) : null}
    </section>
  );
}
