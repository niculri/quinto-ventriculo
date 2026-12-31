// One test question on screen: statement, figures, alternatives, a short answer or an essay, the verdict and the
// explanations.
import { answerAt, displayOrder, draftOf } from '@qv/quiz';
import type { Round } from '@qv/quiz';
import type { QuizQuestion, QuizUnit } from '@qv/schema';
import { Badge, badgeClass } from '../../../shared/ui/Badge';
import { CountdownBar } from '../../../shared/ui/CountdownBar';
import type { OpenImage } from '../../../shared/ui/ImageViewer';
import { useQuestionFocus } from '../hooks/useQuestionFocus';
import type { QuestionEntry } from '../model/entries';
import { verdictOf } from '../model/verdict';
import { questionCardStrings as s } from './strings/QuestionCard.strings';
import { essayAnswerStrings } from './strings/EssayAnswer.strings';
import { EssayDraftBox, EssayRubric } from './EssayAnswer';
import { Explanation } from './Explanation';
import { Html } from './Html';
import { Options } from './Options';
import { QuestionBody, WithFigure } from './QuestionBody';
import { QuestionFooter } from './QuestionFooter';
import { RevealButton, ShortAnswer } from './ShortAnswer';
import { Verdict } from './Verdict';

/** The question's topic (a neutral label that never wraps past the column) and, as text, where it comes from. */
const TOPIC = `${badgeClass('neutral')} max-w-full`;

function QuestionMeta({
  entry,
  sectionLabel,
  units,
}: {
  entry: QuestionEntry;
  sectionLabel?: string | undefined;
  units?: readonly QuizUnit[] | undefined;
}) {
  const { question, group, number } = entry;
  const unit = units?.find((u) => u.id === question.unit);
  return (
    <div className="meta">
      <span className={TOPIC}>
        <Html className="min-w-0 truncate" html={group.name} />
      </span>
      {unit ? (
        <span className={TOPIC}>
          <span className="min-w-0 truncate">{unit.title}</span>
        </span>
      ) : null}
      {question.kind === 'essay' ? (
        <Badge tone="brand">{essayAnswerStrings.worth(question.points)}</Badge>
      ) : null}
      <span className="qorigen">
        {sectionLabel ? (
          <>
            <Html className="tsec" html={sectionLabel} />
            {' · '}
          </>
        ) : null}
        {s.question.tag}
        {number}
        {question.origin ? (
          <>
            {' · '}
            <Html html={question.origin} />
          </>
        ) : null}
      </span>
    </div>
  );
}

/**
 * The time left, when the round has one; its place stays once answered and in an essay (which has no time), so no
 * question of the round moves up.
 */
function QuestionTimer({
  round,
  question,
  done,
  paused,
  onTimeout,
}: {
  round: Round;
  question: QuizQuestion;
  done: boolean;
  paused: boolean;
  onTimeout: () => void;
}) {
  if (!round.seconds) return null;
  return (
    <div className="mb-3 h-1.5">
      {done || question.kind === 'essay' ? null : (
        // With the question: after «Saltar» another one is at the same index, with all its time.
        <CountdownBar
          key={`${round.id}/${round.index}/${question.id}`}
          seconds={round.seconds}
          paused={paused}
          onTimeout={onTimeout}
        />
      )}
    </div>
  );
}

/** What answers the question before the footer: its alternatives, the box of an essay, or «Mostrar respuesta». */
function AnswerInput({
  round,
  entry,
  order,
  revealed,
  onReveal,
  onAnswer,
  onZoom,
  onWrite,
}: {
  round: Round;
  entry: QuestionEntry;
  order: number[];
  revealed: boolean;
  onReveal: () => void;
  onAnswer: (original: number) => void;
  onZoom: (image: OpenImage) => void;
  onWrite: (text: string) => void;
}) {
  const { question } = entry;
  const answer = answerAt(round);
  if (question.kind === 'choice') {
    return (
      <WithFigure question={question} onZoom={onZoom}>
        <Options
          question={question}
          order={order}
          done={!!answer}
          chosen={answer?.chosen}
          onAnswer={onAnswer}
        />
      </WithFigure>
    );
  }
  if (question.kind === 'essay') {
    return (
      <EssayDraftBox draft={draftOf(round)} done={!!answer} onWrite={onWrite} onReveal={onReveal} />
    );
  }
  return <RevealButton shown={revealed || !!answer} onReveal={onReveal} />;
}

/** What shows under the footer once asked for: a short answer and whether it was known, or an essay's rubric. */
function AnswerShown({
  round,
  question,
  revealed,
  onSelfAssess,
  essay,
}: {
  round: Round;
  question: QuizQuestion;
  revealed: boolean;
  onSelfAssess: (knewIt: boolean) => void;
  essay: EssayActions;
}) {
  const answer = answerAt(round);
  const done = !!answer;
  if (!revealed && !done) return null;
  if (question.kind === 'short') {
    return <ShortAnswer answer={question.answer} done={done} onSelfAssess={onSelfAssess} />;
  }
  if (question.kind === 'essay') {
    return (
      <EssayRubric
        question={question}
        marked={answer?.criteria ?? draftOf(round).criteria}
        done={done}
        onToggle={essay.onToggle}
        onConfirm={essay.onConfirm}
      />
    );
  }
  return null;
}

/** Once answered: the verdict (its place is always there) and the explanations. */
function AnswerVerdict({
  round,
  question,
  order,
  onReport,
}: {
  round: Round;
  question: QuizQuestion;
  order: number[];
  onReport: (() => void) | undefined;
}) {
  const answer = answerAt(round);
  return (
    <>
      <Verdict verdict={verdictOf(question, answer, order)} onReport={onReport} />
      {answer ? (
        <div>
          <Explanation question={question} order={order} chosen={answer.chosen} />
        </div>
      ) : null}
    </>
  );
}

export interface EssayActions {
  onWrite: (text: string) => void;
  onToggle: (id: string) => void;
  onConfirm: () => void;
}

export function QuestionCard({
  round,
  entry,
  sectionLabel,
  units,
  revealed,
  skippable,
  paused = false,
  onReveal,
  onAnswer,
  onSelfAssess,
  onNext,
  onSkip,
  onTimeout,
  onZoom,
  onReport,
  essay,
}: {
  round: Round;
  entry: QuestionEntry;
  sectionLabel?: string | undefined;
  units?: readonly QuizUnit[] | undefined;
  revealed: boolean;
  /** «Saltar» is offered: not halfway through a set of questions. */
  skippable: boolean;
  paused?: boolean;
  onReveal: () => void;
  onAnswer: (original: number) => void;
  onSelfAssess: (knewIt: boolean) => void;
  onNext: () => void;
  onSkip: () => void;
  onTimeout: () => void;
  onZoom: (image: OpenImage) => void;
  onReport?: () => void;
  essay: EssayActions;
}) {
  const { question } = entry;
  const answer = answerAt(round);
  const done = !!answer;
  const order = question.kind === 'choice' ? displayOrder(round, entry.info) : [];
  const { nextRef, sectionRef } = useQuestionFocus(round, done, revealed);

  return (
    <section ref={sectionRef} className="wrap quizq" aria-label={s.question.region}>
      <QuestionMeta entry={entry} sectionLabel={sectionLabel} units={units} />
      <QuestionTimer
        round={round}
        question={question}
        done={done}
        paused={paused}
        onTimeout={onTimeout}
      />
      <div className="qcard">
        <QuestionBody question={question} onZoom={onZoom} />
        <AnswerInput
          round={round}
          entry={entry}
          order={order}
          revealed={revealed}
          onReveal={onReveal}
          onAnswer={onAnswer}
          onZoom={onZoom}
          onWrite={essay.onWrite}
        />
        <QuestionFooter
          kind={question.kind}
          options={question.kind === 'choice' ? question.options.length : 0}
          done={done}
          skippable={skippable}
          last={round.index + 1 === round.queue.length}
          nextRef={nextRef}
          onSkip={onSkip}
          onNext={onNext}
        />
        <AnswerShown
          round={round}
          question={question}
          revealed={revealed}
          onSelfAssess={onSelfAssess}
          essay={essay}
        />
        <AnswerVerdict round={round} question={question} order={order} onReport={onReport} />
      </div>
    </section>
  );
}
