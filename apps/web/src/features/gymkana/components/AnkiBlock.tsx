// The «Modo Anki» tab: the gymkana as an Anki deck (a unit of the assessment, like a week), what it has today and
// «Estudiar», which turns it on first when it is off and leaves the notice to undo that; its cards and statistics.
import { Link } from 'react-router';
import { ChartColumn, Play } from 'lucide-react';
import type { Counts } from '@qv/srs';
import { activation } from '@qv/study';
import { paths } from '../../../shared/lib/paths';
import { preloadOnIntent } from '../../../shared/lib/preload';
import { Skeleton } from '../../../shared/ui/Loading';
import { ActionToast } from '../../../shared/ui/Toast';
import { boxPad, button, card } from '../../../shared/ui/styles';
import { FROM_GYMKANA } from '../../catalog/model/gymkana';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { simpleDeckTreeStrings } from '../../decks/components/strings/SimpleDeckTree.strings';
import { useDeck } from '../../decks/hooks/useDeck';
import { useDeckSwitches } from '../../decks/hooks/useDeckSwitches';
import { activationNotice } from '../../decks/model/activationNotice';
import { allNodes, isOff, rowsToTurnOn, rowSwitch } from '../../decks/model/deckTree';
import { DayLoad } from '../../progress/components/DeckCounts';
import { useDeckCounts } from '../../progress/hooks/useDeckCounts';
import { useStudyPlan } from '../../progress/queries';
import { ankiBlockStrings as s } from './strings/AnkiBlock.strings';

export function AnkiBlock({ node }: { node: CourseDeckNode }) {
  const plan = useStudyPlan();
  const nodes = allNodes(node);
  const a = plan.data ? activation(nodes, plan.data) : null;
  const row = a ? rowSwitch(node, nodes, a) : null;
  const turnOn = a && row ? rowsToTurnOn(node, nodes, a, row) : [];
  const off = !!row && isOff(row);
  const deck = useDeck(node.id);
  // Off, today is what it would give once «Estudiar» turns it on.
  const today = useDeckCounts(deck.data, turnOn);
  const own = today.counts?.get(node.id);
  const { notice, failed, starting, turnOnAndStudy, save } = useDeckSwitches(
    node.id,
    node.ref.course.id,
  );
  const t = simpleDeckTreeStrings.tree;
  return (
    <div className={`${card} ${boxPad}`}>
      <p className="text-sm text-muted">{s.text}</p>
      <div role="group" aria-label={s.todayLabel} className="mt-4 text-sm tabular-nums">
        <div className="flex h-6 items-center gap-1 font-medium">
          {`${s.today} `}
          <TodayLoad
            counts={own}
            medianAnswerMs={plan.data?.medianAnswerMs}
            failed={deck.isError || !!today.error}
            counted={!!today.data}
          />
        </div>
        <p aria-hidden={!off} className={`text-xs text-muted ${off ? '' : 'invisible'}`}>
          {s.off}
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <StudyLink
          node={node}
          ready={!!plan.data}
          busy={starting === node.id}
          onStudy={turnOn.length ? () => turnOnAndStudy(node, turnOn, FROM_GYMKANA) : null}
        />
        <Link
          to={paths.cards(node.ref, FROM_GYMKANA)}
          className={`${button.base} ${button.secondary}`}
        >
          {s.seeStations}
        </Link>
        <Link
          to={paths.deckStats(node.ref, FROM_GYMKANA)}
          className={`${button.base} ${button.secondary}`}
        >
          <ChartColumn className="size-4" aria-hidden="true" />
          {` ${s.stats}`}
        </Link>
      </div>
      {failed ? (
        <p role="alert" className="mt-2 text-sm text-state-learn">
          {t.failed}
        </p>
      ) : null}
      {notice ? (
        <ActionToast
          action={t.undo}
          onAction={() => save(notice.undo)}
          closeLabel={t.close}
          onClose={activationNotice.clear}
        >
          {t.turnedOn(notice.label)}
        </ActionToast>
      ) : null}
    </div>
  );
}

/** Today's cards and minutes; grey while counting, and a note when it cannot count. */
function TodayLoad({
  counts,
  medianAnswerMs,
  failed,
  counted,
}: {
  counts: Counts | undefined;
  /** Undefined until the plan is read. */
  medianAnswerMs: number | null | undefined;
  failed: boolean;
  counted: boolean;
}) {
  if (counts && medianAnswerMs !== undefined) {
    return (
      <DayLoad
        counts={counts}
        medianAnswerMs={medianAnswerMs}
        detail
        split
        side="right"
        empty={s.nothing}
      />
    );
  }
  if (failed) return <span className="font-normal text-muted">{s.todayFailed}</span>;
  // Counted with what the students have: a gymkana only the draft has gets no count until it is published.
  if (counted) return <span className="font-normal text-muted">{s.unpublished}</span>;
  return <Skeleton className="h-4 w-36" />;
}

/** A link once it is on; a button that turns it on first while it is off, and waits for the plan to know which. */
function StudyLink({
  node,
  ready,
  busy,
  onStudy,
}: {
  node: CourseDeckNode;
  ready: boolean;
  busy: boolean;
  onStudy: (() => void) | null;
}) {
  const className = `${button.base} ${button.primary}`;
  const label = (
    <>
      <Play className="size-4" aria-hidden="true" />
      {` ${s.study}`}
    </>
  );
  if (ready && !onStudy) {
    return (
      <Link
        to={paths.deckStudy(node.ref, FROM_GYMKANA)}
        {...preloadOnIntent('anki-study')}
        className={className}
      >
        {label}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={onStudy ?? undefined}
      disabled={!ready || busy}
      aria-busy={busy}
      {...preloadOnIntent('anki-study')}
      className={className}
    >
      {label}
    </button>
  );
}
