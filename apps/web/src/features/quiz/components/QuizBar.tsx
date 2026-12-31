// The bar over a question: back to the cover, where the round goes, its score, «Reiniciar», «Terminar» and the progress.
import type { Ref } from 'react';
import { progress, score } from '@qv/quiz';
import type { Round } from '@qv/quiz';
import { Check, Flag, RotateCcw, X } from 'lucide-react';
import { BackButton } from '../../../shared/ui/BackButton';
import { FullscreenButton } from '../../../shared/ui/FullscreenButton';
import { button } from '../../../shared/ui/styles';
import { quizBarStrings as s } from './strings/QuizBar.strings';

const HBTN = `hbtn ${button.base} ${button.small}`;

function Counts({
  round,
  fullscreen,
  onToggleFullscreen,
  restartRef,
  finishRef,
  onRestart,
  onFinish,
}: {
  round: Round;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  restartRef: Ref<HTMLButtonElement>;
  finishRef: Ref<HTMLButtonElement>;
  onRestart: () => void;
  onFinish: () => void;
}) {
  const result = score(round);
  return (
    <>
      <span className="cont" aria-label={s.bar.position}>
        {round.index + 1} / {round.queue.length}
      </span>
      <span className="marca" aria-label={s.bar.score(result.correct, result.wrong)}>
        <span className="vb">
          <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
          <b>{result.correct}</b>
        </span>
        <span className="vm">
          <X className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
          <b>{result.wrong}</b>
        </span>
      </span>
      <span className="hacc">
        <FullscreenButton fullscreen={fullscreen} onToggle={onToggleFullscreen} />
        <button
          ref={restartRef}
          type="button"
          className={HBTN}
          title={s.bar.restart}
          aria-label={s.bar.restart}
          onClick={onRestart}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          <span>{s.bar.restartShort}</span>
        </button>
        <button
          ref={finishRef}
          type="button"
          className={HBTN}
          title={s.bar.finishHint}
          aria-label={s.bar.finish}
          onClick={onFinish}
        >
          <Flag className="size-4" aria-hidden="true" />
          <span>{s.bar.finishShort}</span>
        </button>
      </span>
    </>
  );
}

export function QuizBar({
  round,
  backLabel,
  fullscreen,
  onToggleFullscreen,
  restartRef,
  finishRef,
  onBack,
  onRestart,
  onFinish,
}: {
  round: Round;
  backLabel: string;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  restartRef: Ref<HTMLButtonElement>;
  finishRef: Ref<HTMLButtonElement>;
  onBack: () => void;
  onRestart: () => void;
  onFinish: () => void;
}) {
  return (
    <div className="qz-bar">
      <div className="wrap hrow">
        <BackButton label={backLabel} onClick={onBack} className="sm:-ml-2.5" />
        <span className="hgrow" />
        <Counts
          round={round}
          fullscreen={fullscreen}
          onToggleFullscreen={onToggleFullscreen}
          restartRef={restartRef}
          finishRef={finishRef}
          onRestart={onRestart}
          onFinish={onFinish}
        />
      </div>
      <div className="wrap">
        <div className="pb">
          <i style={{ width: `${progress(round) * 100}%` }} />
        </div>
      </div>
    </div>
  );
}
