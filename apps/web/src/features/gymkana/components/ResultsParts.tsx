// The parts of the «Resultados» tab: the figures, how it goes by priority and by region, the stations missed most
// (with a round of just them) and the rounds, the latest first.
import { useState } from 'react';
import type { PastRound } from '@qv/schema/user';
import { formatDateTime } from '../../../shared/lib/dates';
import { button, card } from '../../../shared/ui/styles';
import { percent } from '../model/results';
import type { Cut, GymkanaResults, HardStation, Tally } from '../model/results';
import type { GymkanaStations } from '../model/stations';
import { resultsPartsStrings as s } from './strings/ResultsParts.strings';

const ROUNDS_SHOWN = 10;

export function ResultsFigures({ results }: { results: GymkanaResults }) {
  const items = [
    [s.finished, results.finished.toLocaleString('es-CL')],
    [s.answered, results.totals.answered.toLocaleString('es-CL')],
    [s.right, s.percent(percent(results.totals))],
  ] as const;
  return (
    <section aria-label={s.figures} className={`${card} p-4 sm:p-6`}>
      <dl className="grid grid-cols-3 gap-3">
        {items.map(([label, value]) => (
          // The figures on one line, also when a label takes two on a phone.
          <div key={label} className="flex min-w-0 flex-col">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-auto pt-0.5 font-serif text-2xl font-semibold tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {results.partial ? <PartialNote cut={results.partial} /> : null}
    </section>
  );
}

function PartialNote({ cut }: { cut: Cut }) {
  const lines = [
    cut.rounds === null ? null : s.partialRounds(cut.rounds),
    cut.answers === null ? null : s.partialAnswers(cut.answers),
  ];
  return <p className="mt-3 text-xs text-muted">{lines.filter((l) => l !== null).join(' ')}</p>;
}

function TallyRow({ label, tally }: { label: string; tally: Tally }) {
  const share = percent(tally);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,12rem)_1fr_7.5rem]">
      <span className="min-w-0 break-words">{label}</span>
      <span className="col-span-2 row-start-2 h-2 overflow-hidden rounded-full bg-surface-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        <span className="block h-full rounded-full bg-brand" style={{ width: `${share}%` }} />
      </span>
      <span className="text-right text-muted tabular-nums">
        {tally.answered ? `${s.tally(tally.right, tally.answered)} · ${s.percent(share)}` : s.none}
      </span>
    </li>
  );
}

export function TallyList({
  title,
  rows,
}: {
  title: string;
  rows: readonly { key: string; label: string; tally: Tally }[];
}) {
  return (
    <section className="mt-6">
      <h2 className="text-sm font-medium">{title}</h2>
      <ul className="divide-y divide-border text-sm">
        {rows.map((r) => (
          <TallyRow key={r.key} label={r.label} tally={r.tally} />
        ))}
      </ul>
    </section>
  );
}

export function Hardest({
  hardest,
  places,
  replacing,
  onPractice,
}: {
  hardest: readonly HardStation[];
  places: GymkanaStations['places'];
  replacing: boolean;
  onPractice: (stations: string[]) => void;
}) {
  const regions = new Map(places.regions.map((r) => [r.tag, r.label]));
  return (
    <section className="mt-6">
      <h2 className="text-sm font-medium">{s.hardest}</h2>
      <ol className="divide-y divide-border text-sm">
        {hardest.map(({ station, wrong, answered }) => (
          <li key={station.key} className="flex items-baseline gap-4 py-2.5">
            <span className="min-w-0 flex-1 break-words">
              {station.name}
              {station.region ? (
                <span className="block text-xs text-muted">{regions.get(station.region)}</span>
              ) : null}
            </span>
            <span className="flex-none text-muted tabular-nums">{s.missed(wrong, answered)}</span>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onPractice(hardest.map((h) => h.station.key))}
          className={`${button.base} ${button.secondary}`}
        >
          {s.practice(hardest.length)}
        </button>
        {replacing ? <span className="text-sm text-muted">{s.replaces}</span> : null}
      </div>
    </section>
  );
}

function RoundRow({ round }: { round: PastRound }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
      <span className="tabular-nums">{formatDateTime(round.startedAt)}</span>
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

export function RoundList({ rounds }: { rounds: readonly PastRound[] }) {
  const [shown, setShown] = useState(ROUNDS_SHOWN);
  return (
    <section className="mt-6">
      <h2 className="text-sm font-medium">{s.rounds}</h2>
      <ol className="divide-y divide-border text-sm">
        {rounds.slice(0, shown).map((r) => (
          <RoundRow key={r.id} round={r} />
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
