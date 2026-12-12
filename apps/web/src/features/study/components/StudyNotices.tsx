// The notices above the card: a heavy day (with «Seguir» and «Parar por hoy») and a session that stopped (with what it
// did not save and «Reintentar»).
import { useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import type { Counts } from '@qv/srs';
import { minutesText, totalCards } from '@qv/study';
import type { SaveFailure } from '@qv/study';
import { Notice } from '../../../shared/ui/Notice';
import { button } from '../../../shared/ui/styles';
import type { SaveQueue } from '../api/SaveQueue';
import { failureText } from '../model/messages';
import { studyNoticesStrings } from './strings/StudyNotices.strings';

export function HeavyDayNotice({
  opening,
  minutes,
  deckPath,
  onGoOn,
}: {
  opening: Counts;
  minutes: number;
  deckPath: string;
  onGoOn: () => void;
}) {
  return (
    <div className="pb-2">
      <Notice
        title={studyNoticesStrings.heavy.title(
          totalCards(opening).toLocaleString('es-CL'),
          minutesText(minutes),
        )}
        tone="info"
      >
        <p>{studyNoticesStrings.heavy.text}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onGoOn}
            className={`${button.base} ${button.secondary} py-1.5`}
          >
            {studyNoticesStrings.heavy.goOn}
          </button>
          <Link to={deckPath} className={`${button.base} ${button.ghost} py-1.5`}>
            {studyNoticesStrings.heavy.stop}
          </Link>
        </div>
      </Notice>
    </div>
  );
}

export function SessionStopped({
  failure,
  saves,
}: {
  failure: SaveFailure;
  saves: Pick<SaveQueue, 'subscribe' | 'notSaved' | 'retry' | 'discard'>;
}) {
  const notSaved = useSyncExternalStore(saves.subscribe, () => saves.notSaved);
  // An undo the database refused for a card changed elsewhere stays refused: only loading again helps.
  const retry = failure.kind !== 'changedElsewhere';
  return (
    <div className="pb-2">
      <Notice title={studyNoticesStrings.stopped.title}>
        <p>{failureText(failure)}</p>
        {notSaved > 0 ? (
          <p className="mt-1">{studyNoticesStrings.stopped.notSaved(notSaved)}</p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          {retry ? (
            <button
              type="button"
              className={`${button.base} ${button.primary}`}
              onClick={saves.retry}
            >
              {studyNoticesStrings.stopped.retry}
            </button>
          ) : null}
          <button
            type="button"
            className={`${button.base} ${button.secondary}`}
            onClick={() => {
              saves.discard();
              window.location.reload();
            }}
          >
            {studyNoticesStrings.stopped.reload}
          </button>
        </div>
      </Notice>
    </div>
  );
}
