// A final review once its data is read: choosing what to review, its round and its end.
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { paths } from '../../../shared/lib/paths';
import { answerBar, studyScreen, studyScreenFull } from '../../../shared/ui/styles';
import { studyBackLabel } from '../../catalog/model/tree';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { BackButton } from '../../../shared/ui/BackButton';
import { FullscreenButton } from '../../../shared/ui/FullscreenButton';
import { cardKey, reviewPools, startRound } from '@qv/study';
import type { Round, StudyData } from '@qv/study';
import { studyKeys } from '../../progress/queries';
import type { CardRef } from '../../progress/api/repository';
import { usePracticeRecorder } from '../../stats/hooks/usePracticeRecorder';
import { useSessionActivity } from '../hooks/useSessionActivity';
import { useStudyFullscreen } from '../hooks/useStudyFullscreen';
import { ChooseReview } from './ChooseReview';
import { ReviewMenu } from './ReviewMenu';
import { ReviewScreen } from './ReviewScreen';
import { RoundDone } from './RoundDone';
import { ShortcutsPopover } from './ShortcutsPopover';
import { sharedStrings } from '../../../shared/strings/shared.strings';
import { chooseReviewStrings } from './strings/ChooseReview.strings';
import { finalReviewStrings } from './strings/FinalReview.strings';

export function FinalReview({ node, data }: { node: CourseDeckNode; data: StudyData }) {
  const { fullscreen, toggle: toggleFullscreen } = useStudyFullscreen();
  const [round, setRound] = useState<Round | null>(null);
  const [marks, setMarks] = useState<ReadonlyMap<string, number>>(() => new Map());
  // Only to choose: a mark made in a round counts for the next one.
  const choosing = round === null;
  const pools = choosing ? reviewPools(data, marks) : { all: [], hard: [] };
  const deckPath = paths.deck(node.ref);
  const client = useQueryClient();
  const markedRef = useRef(false);
  const finished = !!round && !round.queue[0];
  const { add: addPractice } = usePracticeRecorder(finished);
  const [answered, setAnswered] = useState(0);
  useSessionActivity(node.id, { answered, finished, final: true });

  useEffect(() => {
    document.title = sharedStrings.pageTitle(chooseReviewStrings.review.title(node.label));
    return () => {
      document.title = sharedStrings.siteName;
      // Only a mark can have changed something.
      if (markedRef.current) void client.invalidateQueries({ queryKey: studyKeys.all });
    };
  }, [client, node.label]);

  const left = round ? round.queue.length : null;
  return (
    <div className={fullscreen ? studyScreenFull : studyScreen}>
      <div className={`${answerBar} min-h-11 pb-2`}>
        <BackButton to={deckPath} label={studyBackLabel(node)} className="justify-self-start" />
        <p className="min-w-0 truncate text-center text-sm font-medium tabular-nums sm:text-base">
          {left ? finalReviewStrings.review.left(left) : finalReviewStrings.review.bar}
        </p>
        <div className="flex min-w-0 items-center justify-end gap-1">
          <ShortcutsPopover mode="review" />
          <FullscreenButton fullscreen={fullscreen} onToggle={toggleFullscreen} />
          {round?.queue[0] ? (
            <ReviewMenu
              current={round.queue[0]}
              revealed={round.revealed}
              flag={marks.get(cardKey(round.queue[0])) ?? flagOf(data, round.queue[0])}
              onMarked={(key, flag) => {
                markedRef.current = true;
                setMarks((m) => new Map(m).set(key, flag));
              }}
            />
          ) : null}
        </div>
      </div>
      {!round ? (
        <ChooseReview node={node} pools={pools} onChoose={(cards) => setRound(startRound(cards))} />
      ) : round.queue[0] ? (
        <ReviewScreen
          round={round}
          onChange={setRound}
          onAnswer={(deckId) => {
            addPractice(deckId);
            setAnswered((n) => n + 1);
          }}
          current={round.queue[0]}
        />
      ) : (
        <RoundDone
          round={round}
          deckPath={deckPath}
          label={node.label}
          onAgain={() => setRound(null)}
        />
      )}
    </div>
  );
}

// The final review asks only cards already seen, which have their row.
function flagOf(data: StudyData, card: CardRef): number {
  /* v8 ignore next */
  return data.rows.get(cardKey(card))?.flag ?? 0;
}
