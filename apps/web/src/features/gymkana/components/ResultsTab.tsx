// The «Resultados» tab: what the student has seen of the gymkana as cards (with its statistics) and, under it, how
// the writing mode has gone, or what it will show once there is a round.
import { Link } from 'react-router';
import type { CaRound } from '@qv/gymkana';
import { paths } from '../../../shared/lib/paths';
import { Loading } from '../../../shared/ui/Loading';
import { ErrorWithRetry } from '../../../shared/ui/Notice';
import { button, card } from '../../../shared/ui/styles';
import { FROM_GYMKANA } from '../../catalog/model/gymkana';
import { descendants } from '../../catalog/model/tree';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { useDeckProgress, usePreferences } from '../../progress/queries';
import { useGymkanaResults } from '../hooks/useGymkanaResults';
import type { GymkanaResults } from '../model/results';
import type { GymkanaStations } from '../model/stations';
import { Hardest, ResultsFigures, RoundList, TallyList } from './ResultsParts';
import { caStartStrings } from './strings/CaStart.strings';
import { resultsPartsStrings } from './strings/ResultsParts.strings';
import { resultsTabStrings as s } from './strings/ResultsTab.strings';

export function ResultsTab({
  quizId,
  data,
  round,
  node,
  onPractice,
  onCa,
}: {
  quizId: string;
  data: GymkanaStations;
  round: CaRound | null;
  node: CourseDeckNode;
  onPractice: (stations: string[]) => void;
  onCa: () => void;
}) {
  const { results, error, retry } = useGymkanaResults({ quizId, data, round });
  let body;
  if (results === null && error) body = <ErrorWithRetry error={error} onRetry={retry} />;
  else if (results === null) body = <Loading text={s.loading} />;
  else if (!results.rounds.length) body = <NoRounds onCa={onCa} />;
  else {
    body = (
      <Results
        results={results}
        data={data}
        replacing={!!round && !round.finished}
        onPractice={onPractice}
      />
    );
  }
  return (
    <>
      <AnkiSummary node={node} />
      <div className="mt-4">{body}</div>
    </>
  );
}

/** The cards seen (its place kept, the same text unseen, until the progress arrives) and the deck's statistics. */
function AnkiSummary({ node }: { node: CourseDeckNode }) {
  const { prefs } = usePreferences();
  const progress = useDeckProgress(prefs);
  const ids = new Set(descendants(node).map((n) => n.id));
  const seen = progress.data?.filter((p) => ids.has(p.deckId)).reduce((n, p) => n + p.seen, 0);
  return (
    <section
      aria-label={s.anki}
      className={`${card} grid gap-3 p-4 sm:flex sm:items-center sm:gap-4 sm:px-6`}
    >
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-medium">{s.anki}</span>
        {' · '}
        <span className={seen === undefined ? 'invisible' : 'text-muted'}>
          {s.seen(seen ?? node.cardCount, node.cardCount)}
        </span>
      </p>
      <Link
        to={paths.deckStats(node.ref, FROM_GYMKANA)}
        className={`${button.base} ${button.secondary} justify-self-start py-1.5`}
      >
        {s.stats}
      </Link>
    </section>
  );
}

function NoRounds({ onCa }: { onCa: () => void }) {
  return (
    <div className={`${card} p-4 sm:p-6`}>
      <h2 className="font-serif text-lg font-semibold">{s.emptyTitle}</h2>
      <p className="mt-2 text-sm text-muted">{s.emptyText}</p>
      <button type="button" onClick={onCa} className={`${button.base} ${button.primary} mt-4`}>
        {s.goToCa}
      </button>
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
