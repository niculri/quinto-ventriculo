// The writing mode's statistics: how its rounds have gone, or what it will show once there is a round.
import { Link } from 'react-router';
import type { CaRound } from '@qv/gymkana';
import { Loading } from '../../../shared/ui/Loading';
import { ErrorWithRetry } from '../../../shared/ui/Notice';
import { button, card } from '../../../shared/ui/styles';
import { useGymkanaResults } from '../hooks/useGymkanaResults';
import type { GymkanaResults } from '../model/results';
import type { GymkanaStations } from '../model/stations';
import { Hardest, ResultsFigures, RoundList, TallyList } from './ResultsParts';
import { caStartStrings } from './strings/CaStart.strings';
import { resultsPartsStrings } from './strings/ResultsParts.strings';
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
    <div className={`${card} p-4 sm:p-6`}>
      <h2 className="font-serif text-lg font-semibold">{s.emptyTitle}</h2>
      <p className="mt-2 text-sm text-muted">{s.emptyText}</p>
      <Link to={ca} className={`${button.base} ${button.primary} mt-4`}>
        {s.goToCa}
      </Link>
    </div>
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
  const p = resultsPartsStrings;
  return (
    <>
      <ResultsFigures results={results} />
      {results.byPriority.length > 1 ? (
        <TallyList
          title={p.byPriority}
          rows={results.byPriority.map((t) => ({
            key: String(t.priority),
            label: caStartStrings.priority(t.priority),
            tally: t,
          }))}
        />
      ) : null}
      {results.byRegion.length ? (
        <TallyList
          title={p.byRegion}
          rows={results.byRegion.map((t) => ({ key: t.tag, label: t.label, tally: t }))}
        />
      ) : null}
      {results.hardest.length ? (
        <Hardest
          hardest={results.hardest}
          places={data.places}
          replacing={replacing}
          onPractice={onPractice}
        />
      ) : null}
      <RoundList rounds={results.rounds} />
    </>
  );
}
