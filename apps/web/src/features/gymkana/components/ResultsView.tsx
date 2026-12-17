// The writing mode's statistics: how its rounds have gone, or what it will show once there is a round.
import { Link } from 'react-router';
import type { CaRound } from '@qv/gymkana';
import { Loading } from '../../../shared/ui/Loading';
import { ErrorWithRetry } from '../../../shared/ui/Notice';
import { boxPad, button, card } from '../../../shared/ui/styles';
import { useGymkanaResults } from '../hooks/useGymkanaResults';
import type { Cut, Tally } from '../../quiz/model/tallies';
import { percent } from '../../quiz/model/tallies';
import { Hardest, ResultsFigures, RoundList, TallyList } from '../../quiz/components/ResultsParts';
import { resultsPartsStrings as p } from '../../quiz/components/strings/ResultsParts.strings';
import type { GymkanaResults } from '../model/results';
import type { GymkanaStations } from '../model/stations';
import { caStartStrings } from './strings/CaStart.strings';
import { resultsViewStrings as s } from './strings/ResultsView.strings';

export function ResultsView({
  quizId,
  data,
  round,
  onPractice,
  ca,
}: {
  quizId: string;
  data: GymkanaStations;
  round: CaRound | null;
  onPractice: (stations: string[]) => void;
  /** The gymkana's page on its «Modo CA» tab. */
  ca: string;
}) {
  const { results, error, retry } = useGymkanaResults({ quizId, data, round });
  if (results === null && error) return <ErrorWithRetry error={error} onRetry={retry} />;
  if (results === null) return <Loading text={s.loading} />;
  if (!results.rounds.length) return <NoRounds ca={ca} />;
  return (
    <Results
      results={results}
      data={data}
      replacing={!!round && !round.finished}
      onPractice={onPractice}
    />
  );
}

function NoRounds({ ca }: { ca: string }) {
  return (
    <div className={`${card} ${boxPad}`}>
      <h2 className="font-serif text-lg font-semibold">{s.emptyTitle}</h2>
      <p className="mt-2 text-sm text-muted">{s.emptyText}</p>
      <Link to={ca} className={`${button.base} ${button.primary} mt-4`}>
        {s.goToCa}
      </Link>
    </div>
  );
}

const rowOf = (key: string, label: string, tally: Tally) => ({
  key,
  label,
  share: percent(tally),
  text: tally.answered
    ? `${p.tally(tally.right, tally.answered)} · ${p.percent(percent(tally))}`
    : p.none,
});

function partialNote(cut: Cut | null) {
  if (!cut) return null;
  const lines = [
    cut.rounds === null ? null : s.partialRounds(cut.rounds),
    cut.answers === null ? null : s.partialAnswers(cut.answers),
  ];
  return lines.filter((l) => l !== null).join(' ');
}

export function Figures({ results }: { results: GymkanaResults }) {
  return (
    <ResultsFigures
      label={s.figures}
      items={[
        [p.finished, results.finished.toLocaleString('es-CL')],
        [s.answered, results.totals.answered.toLocaleString('es-CL')],
        [p.right, p.percent(percent(results.totals))],
      ]}
      note={partialNote(results.partial)}
    />
  );
}

function Results({
  results,
  data,
  replacing,
  onPractice,
}: {
  results: GymkanaResults;
  data: GymkanaStations;
  replacing: boolean;
  onPractice: (stations: string[]) => void;
}) {
  const regions = new Map(data.places.regions.map((r) => [r.tag, r.label]));
  return (
    <>
      <Figures results={results} />
      {results.byPriority.length > 1 ? (
        <TallyList
          title={s.byPriority}
          rows={results.byPriority.map((t) =>
            rowOf(String(t.priority), caStartStrings.priority(t.priority), t),
          )}
        />
      ) : null}
      {results.byRegion.length ? (
        <TallyList
          title={s.byRegion}
          rows={results.byRegion.map((t) => rowOf(t.tag, t.label, t))}
        />
      ) : null}
      {results.hardest.length ? (
        <Hardest
          items={results.hardest.map(({ station, answered, wrong }) => ({
            key: station.key,
            label: station.name,
            hint: station.region ? regions.get(station.region) : null,
            answered,
            wrong,
          }))}
          practice={s.practice(results.hardest.length)}
          replacing={replacing}
          onPractice={onPractice}
        />
      ) : null}
      <RoundList rounds={results.rounds} />
    </>
  );
}
