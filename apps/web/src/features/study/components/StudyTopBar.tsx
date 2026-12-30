// The study screen's top bar: «Volver», what is left (the three counts, or the time in the simple mode), the card's
// flag, «Deshacer», «Rehacer», fullscreen and «Más», with the card's material in it and its one-time tip on it.
import { Flag, Maximize2, Minimize2, Redo2, Undo2 } from 'lucide-react';
import type { Counts } from '@qv/srs';
import { FLAGS } from '@qv/study';
import type { Shown } from '@qv/study';
import { paths } from '../../../shared/lib/paths';
import { BackButton } from '../../../shared/ui/BackButton';
import { answerBar, button, fingerArea } from '../../../shared/ui/styles';
import { keys } from '../../../shared/ui/keys';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { CountNumbers, DayLoad } from '../../progress/components/DeckCounts';
import type { StudyActions } from '../hooks/useStudySession';
import type { StudyExit } from '../model/exit';
import { useTip } from '../../tips/hooks/useTip';
import { useCardMaterial } from '../hooks/useCardMaterial';
import { MoreMenu } from './MoreMenu';
import { SimpleMenu } from './SimpleMenu';
import { studyTopBarStrings } from './strings/StudyTopBar.strings';
import { reviewMenuStrings } from './strings/ReviewMenu.strings';

/** «Marcar para revisar» is one flag; a card flagged otherwise in the full mode also counts as marked. */
const REVIEW_FLAG = 1;

interface StudyTopBarProps {
  counts: Counts;
  shown: Shown | null;
  flag: number;
  canUndo: boolean;
  canRedo: boolean;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  act: StudyActions;
  node: CourseDeckNode;
  exit: StudyExit;
  full: boolean;
  medianAnswerMs: number | null;
  onReport: () => void;
  revealed: boolean;
  /** Cards answered in this session: the tip shows from the second answer on. */
  answered: number;
  /** How many changes wait for the connection: while any does, the bar says so where it tells what is left. */
  unsaved: number;
  /** Too many wait: nothing else is taken, so the menus are off. */
  held: boolean;
}

export function StudyTopBar({
  counts,
  shown,
  flag: currentFlag,
  canUndo,
  canRedo,
  fullscreen,
  onToggleFullscreen,
  act,
  node,
  exit,
  full,
  medianAnswerMs,
  onReport,
  revealed,
  answered,
  unsaved,
  held,
}: StudyTopBarProps) {
  const material = useCardMaterial(shown?.entry.deckId);
  const tip = useTip('tip-material', revealed && !!material && answered > 0);
  return (
    <div className={`${answerBar} pb-2`}>
      <BackButton to={exit.to} label={exit.label} className="justify-self-start" />
      <div
        className="flex min-w-0 justify-center"
        aria-label={
          unsaved > 0 ? studyTopBarStrings.topBar.connection : studyTopBarStrings.topBar.left
        }
        role="group"
      >
        <Left
          counts={counts}
          shown={shown}
          full={full}
          medianAnswerMs={medianAnswerMs}
          unsaved={unsaved}
        />
      </div>
      <div className="flex min-w-0 items-center justify-end gap-1">
        <FlagMark full={full} flag={currentFlag} />
        <UndoButton canUndo={canUndo} onUndo={act.undo} />
        <RedoButton canRedo={canRedo} onRedo={act.redo} />
        <FullscreenButton fullscreen={fullscreen} onToggle={onToggleFullscreen} />
        {full ? (
          <MoreMenu
            disabled={!shown || held}
            onBury={act.hide}
            onFlag={act.flag}
            currentFlag={currentFlag}
            optionsPath={paths.deckOptions({ deck: node.id })}
            onReport={onReport}
            material={material}
            revealed={revealed}
            hint={tip.show}
            onHintSeen={tip.close}
          />
        ) : (
          <SimpleMenu
            disabled={!shown || held}
            marked={currentFlag !== 0}
            onHide={act.hide}
            onMark={() => act.flag(currentFlag || REVIEW_FLAG)}
            onReport={onReport}
            material={material}
            revealed={revealed}
            hint={tip.show}
            onHintSeen={tip.close}
          />
        )}
      </div>
    </div>
  );
}

// What is left of the day, or how much waits for the connection while it is down: in the same place, so nothing moves.
function Left({
  counts,
  shown,
  full,
  medianAnswerMs,
  unsaved,
}: {
  counts: Counts;
  shown: Shown | null;
  full: boolean;
  medianAnswerMs: number | null;
  unsaved: number;
}) {
  if (unsaved > 0) {
    return (
      <span
        title={studyTopBarStrings.topBar.offlineTitle}
        className="truncate text-sm font-medium tabular-nums sm:text-base"
      >
        {studyTopBarStrings.topBar.offline(unsaved)}
      </span>
    );
  }
  return full ? (
    <CountNumbers
      counts={counts}
      current={shown?.entry.kind ?? null}
      className="inline-flex text-base"
    />
  ) : (
    <DayLoad
      counts={counts}
      medianAnswerMs={medianAnswerMs}
      empty=""
      short
      className="truncate text-sm font-medium sm:text-base"
    />
  );
}

function FlagMark({ full, flag }: { full: boolean; flag: number }) {
  const flagInfo = FLAGS.find((f) => f.flag === flag);
  return flagInfo && full ? (
    <Flag
      className="size-5 flex-none"
      style={{ color: flagInfo.color, fill: flagInfo.color }}
      role="img"
      aria-label={studyTopBarStrings.topBar.flag(flagInfo.label)}
    />
  ) : flag && !full ? (
    <Flag
      className="size-5 flex-none text-brand"
      style={{ fill: 'currentColor' }}
      role="img"
      aria-label={reviewMenuStrings.topBar.marked}
    />
  ) : (
    // Its place stays: marking does not move what is on top.
    <span className="size-5 flex-none" aria-hidden="true" />
  );
}

function UndoButton({ canUndo, onUndo }: { canUndo: boolean; onUndo: () => void }) {
  return (
    <button
      type="button"
      disabled={!canUndo}
      onClick={(e) => {
        onUndo();
        // Focus does not stay here: space and Enter have to keep showing the answer.
        e.currentTarget.blur();
      }}
      className={`${button.base} ${button.ghost} ${fingerArea}`}
      aria-label={studyTopBarStrings.topBar.undo}
      title={studyTopBarStrings.topBar.undoTitle(keys('Ctrl+Z'))}
    >
      <Undo2 className="size-5 sm:size-4" aria-hidden="true" />
      <span className="hidden md:inline">{studyTopBarStrings.topBar.undo}</span>
    </button>
  );
}

function RedoButton({ canRedo, onRedo }: { canRedo: boolean; onRedo: () => void }) {
  return (
    <button
      type="button"
      disabled={!canRedo}
      onClick={(e) => {
        onRedo();
        // Focus does not stay here: space and Enter have to keep showing the answer.
        e.currentTarget.blur();
      }}
      className={`${button.base} ${button.ghost} ${fingerArea}`}
      aria-label={studyTopBarStrings.topBar.redo}
      title={studyTopBarStrings.topBar.redoTitle(keys('Ctrl+Y'))}
    >
      <Redo2 className="size-5 sm:size-4" aria-hidden="true" />
    </button>
  );
}

export function FullscreenButton({
  fullscreen,
  onToggle,
}: {
  fullscreen: boolean;
  onToggle: () => void;
}) {
  const label = fullscreen
    ? studyTopBarStrings.topBar.exitFullscreen
    : studyTopBarStrings.topBar.enterFullscreen;
  const title = fullscreen
    ? studyTopBarStrings.topBar.exitFullscreenTitle('F')
    : studyTopBarStrings.topBar.enterFullscreenTitle('F');
  return (
    <button
      type="button"
      onClick={(e) => {
        onToggle();
        e.currentTarget.blur();
      }}
      className={`${button.base} ${button.ghost} ${fingerArea}`}
      aria-label={label}
      aria-pressed={fullscreen}
      title={title}
    >
      {fullscreen ? (
        <Minimize2 className="size-5 sm:size-4" aria-hidden="true" />
      ) : (
        <Maximize2 className="size-5 sm:size-4" aria-hidden="true" />
      )}
    </button>
  );
}
