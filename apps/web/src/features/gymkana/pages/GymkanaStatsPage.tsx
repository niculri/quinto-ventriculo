// «Estadísticas del Modo CA», a page of its own like a deck's: how the writing mode's rounds have gone, with a round
// of the stations missed most.
import { useNavigate } from 'react-router';
import { paths } from '../../../shared/lib/paths';
import { Canonical } from '../../../shared/ui/Canonical';
import { Loading } from '../../../shared/ui/Loading';
import { ErrorWithRetry } from '../../../shared/ui/Notice';
import { NotFoundPage } from '../../../shared/ui/NotFoundPage';
import { SectionFrame } from '../../courses/components/SectionFrame';
import type { SavedSection } from '../../quiz/api/repository';
import { caTab } from '../components/ModeTabs';
import { ResultsView } from '../components/ResultsView';
import { useCaRound } from '../hooks/useCaRound';
import { useGymkana } from '../hooks/useGymkana';
import type { GymkanaStations } from '../model/stations';
import { gymkanaStatsPageStrings as s } from './strings/GymkanaStatsPage.strings';

export function GymkanaStatsPage() {
  const g = useGymkana();
  const { catalog, found, number, assessment, node } = g;
  if (catalog.isError)
    return <ErrorWithRetry error={catalog.error} onRetry={() => void catalog.refetch()} />;
  if (!catalog.data) return <Loading />;
  if (!found || !assessment || !node || !g.quizId) return <NotFoundPage />;
  const { semester, course } = found;
  if (String(semester.number) !== number) {
    return <Canonical path={paths.gymkanaStats(course, assessment.id)} />;
  }
  const cover = paths.gymkana(course, assessment.id);
  let body;
  if (g.error) body = <ErrorWithRetry error={g.error} onRetry={g.retry} />;
  else if (!g.data || !g.savedReady) body = <Loading text={s.preparing} />;
  else
    body = (
      <Stats
        key={g.quizId}
        quizId={g.quizId}
        data={g.data}
        saved={g.saved}
        cover={cover}
        write={paths.gymkanaWrite(course, assessment.id)}
      />
    );
  return (
    <SectionFrame
      semester={semester}
      course={course}
      assessment={assessment}
      title={s.title}
      parent={{ label: s.gymkana, to: cover }}
    >
      <div className="mt-6">{body}</div>
    </SectionFrame>
  );
}

function Stats({
  quizId,
  data,
  saved,
  cover,
  write,
}: {
  quizId: string;
  data: GymkanaStations;
  saved: SavedSection | null;
  cover: string;
  write: string;
}) {
  const ca = useCaRound({ quizId, data, saved });
  const navigate = useNavigate();
  return (
    <ResultsView
      quizId={quizId}
      data={data}
      round={ca.round}
      ca={caTab(cover)}
      onPractice={(stations) => {
        ca.practice(stations);
        void navigate(write);
      }}
    />
  );
}
