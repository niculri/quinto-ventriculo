// A test section's statistics: the figures, the questions seen with a round of the rest, how it goes by group and by
// week (first attempts, with the minimums), the ones missed most and the rounds.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { PastRound } from '@qv/schema/user';
import { boxPad, button, card } from '../../../shared/ui/styles';
import { plainText } from '../model/cover';
import { shareOf } from '../model/share';
import type { HardQuestion, KeyTally, QuizStats as Stats } from '../model/stats';
import type { Cut, Tally } from '../model/tallies';
import { percent } from '../model/tallies';
import { Html } from './Html';
import { Hardest, ResultsFigures, RoundList, TallyList } from './ResultsParts';
import { resultsPartsStrings as p } from './strings/ResultsParts.strings';
import { quizStatsStrings as s } from './strings/QuizStats.strings';

/** «x de n», and from 20 the range; under 10 only how many. */
function shareText(t: Tally) {
  const share = shareOf(t);
  if (share.kind === 'few') return share.answered ? s.few(share.answered) : p.none;
  const count = p.tally(share.right, share.answered);
  return share.kind === 'count' ? count : `${count} · ${s.range(share.low, share.high)}`;
}

function RightFigure({ tally }: { tally: Tally }) {
  const share = shareOf(tally);
  if (share.kind === 'few') {
    return (
      <>
        {s.noShare}
        <span className="block font-sans text-xs font-normal text-muted">{s.fewHint}</span>
      </>
    );
  }
  return (
    <>
      {p.tally(share.right, share.answered)}
      <span className="block font-sans text-xs font-normal text-muted">
        {share.kind === 'range' ? s.range(share.low, share.high) : ' '}
      </span>
    </>
  );
}

function partialNote(cut: Cut | null) {
  if (!cut) return null;
  const lines = [
    cut.rounds === null ? null : s.partialRounds(cut.rounds),
    cut.answers === null ? null : s.partialAnswers(cut.answers),
  ];
  return lines.filter((l) => l !== null).join(' ');
}

function Seen({
  stats,
  replacing,
  onPractice,
}: {
  stats: Stats;
  replacing: boolean;
  onPractice: (ids: string[]) => void;
}) {
  const seen = stats.total - stats.unseen.length;
  const missing = stats.unseen.length;
  return (
    <section className={`${card} mt-3 p-4 sm:px-5`}>
      <p className="text-sm">
        <b className="font-medium">{s.seen(seen, stats.total)}</b>
        <span className="text-muted">{missing ? s.missing(missing) : s.allSeen}</span>
      </p>
      <span className="mt-2 block h-2.5 overflow-hidden rounded-full bg-surface-2">
        <span
          className="block h-full rounded-full bg-brand"
          style={{ width: `${Math.round((seen / stats.total) * 100)}%` }}
        />
      </span>
      {missing ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onPractice(stats.unseen)}
            className={`${button.base} ${button.secondary}`}
          >
            {s.practiceUnseen(missing)}
          </button>
          {replacing ? <span className="text-sm text-muted">{p.replaces}</span> : null}
        </div>
      ) : null}
    </section>
  );
}

const rowsOf = (tallies: readonly KeyTally[], label: (t: KeyTally) => ReactNode) =>
  tallies.map((t) => ({
    key: t.id,
    label: label(t),
    share: shareOf(t.tally).kind === 'few' ? null : percent(t.tally),
    text: shareText(t.tally),
  }));

const hardItem = ({ entry, answered, wrong }: HardQuestion) => ({
  key: entry.question.id,
  label: <span className="line-clamp-2">{plainText(entry.question.prompt)}</span>,
  hint: entry.question.origin
    ? plainText(entry.question.origin)
    : s.question(plainText(entry.group.name), entry.number),
  answered,
  wrong,
});

const roundDetail = (r: PastRound) => `${s.origins[r.origin]} · ${s.questions(r.questionCount)}`;

export function QuizStats({
  stats,
  replacing,
  onPractice,
}: {
  stats: Stats;
  /** A round halfway that a new one would replace. */
  replacing: boolean;
  onPractice: (ids: string[]) => void;
}) {
  return (
    <>
      <ResultsFigures
        label={s.figures}
        items={[
          [p.finished, stats.finished.toLocaleString('es-CL')],
          [s.answered, stats.first.answered.toLocaleString('es-CL')],
          [p.right, <RightFigure key="right" tally={stats.first} />],
        ]}
        note={partialNote(stats.partial)}
      />
      <Seen stats={stats} replacing={replacing} onPractice={onPractice} />
      {stats.essays ? (
        <section className={`${card} mt-3 p-4 sm:px-5`} aria-label={s.essays}>
          <p className="text-sm">
            <b className="font-medium">{s.essayMean(stats.essays.percent)}</b>
            <span className="text-muted">{s.essayAnswers(stats.essays.answers)}</span>
          </p>
        </section>
      ) : null}
      {stats.byGroup.length > 1 ? (
        <TallyList
          wide
          title={s.byGroup}
          rows={rowsOf(stats.byGroup, (t) => <Html html={t.name} />)}
        />
      ) : null}
      {stats.byUnit.length > 1 ? (
        <TallyList wide title={s.byUnit} rows={rowsOf(stats.byUnit, (t) => t.name)} />
      ) : null}
      {stats.hardest.length ? (
        <Hardest
          items={stats.hardest.map(hardItem)}
          practice={s.practiceHardest(stats.hardest.length)}
          replacing={replacing}
          onPractice={onPractice}
        />
      ) : null}
      {stats.rounds.length ? <RoundList rounds={stats.rounds} detail={roundDetail} /> : null}
    </>
  );
}

export function NoRounds({
  test,
  tabs,
  weeks,
}: {
  test: string;
  /** Whether the test has tabs, each with its own rounds. */
  tabs: boolean;
  /** Whether the tab's questions have a week. */
  weeks: boolean;
}) {
  return (
    <div className={`${card} ${boxPad}`}>
      <h2 className="font-serif text-lg font-semibold">{s.emptyTitle(tabs)}</h2>
      <p className="mt-2 text-sm text-muted">{s.emptyText(weeks)}</p>
      <Link to={test} className={`${button.base} ${button.primary} mt-4`}>
        {s.goToTest}
      </Link>
    </div>
  );
}
