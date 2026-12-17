// One test question as its author checks a report of it: statement, figures, the alternatives with the right one
// marked, the answer or the rubric, and the explanations.
import '../styles/quiz.css';
import type { QuizQuestion } from '@qv/schema';
import { Loading } from '../../../shared/ui/Loading';
import { ErrorWithRetry } from '../../../shared/ui/Notice';
import { useQuizDetail, useQuizSection } from '../hooks/useQuizData';
import { themeStyle } from '../model/theme';
import { EssayRubric } from './EssayAnswer';
import { Explanation } from './Explanation';
import { Options } from './Options';
import { QuestionBody, WithFigure } from './QuestionBody';
import { ShortAnswer } from './ShortAnswer';
import { questionPreviewStrings as s } from './strings/QuestionPreview.strings';

const ignore = () => undefined;

function Answer({ question }: { question: QuizQuestion }) {
  if (question.kind === 'choice') {
    const order = question.options.map((_, i) => i);
    return (
      <>
        <WithFigure question={question} onZoom={ignore}>
          <Options question={question} order={order} done chosen={null} onAnswer={ignore} />
        </WithFigure>
        <Explanation question={question} order={order} chosen={null} />
      </>
    );
  }
  if (question.kind === 'short') {
    return (
      <>
        <ShortAnswer answer={question.answer} done onSelfAssess={ignore} />
        <Explanation question={question} order={[]} chosen={null} />
      </>
    );
  }
  return <EssayRubric question={question} marked={[]} done onToggle={ignore} onConfirm={ignore} />;
}

export function QuestionPreview({
  quizId,
  sectionId,
  questionId,
}: {
  quizId: string;
  sectionId: string;
  questionId: string;
}) {
  const quiz = useQuizDetail(quizId);
  const section = useQuizSection(quizId, sectionId);
  const error = quiz.error ?? section.error;
  if (error) {
    return (
      <ErrorWithRetry
        error={error}
        onRetry={() => {
          void quiz.refetch();
          void section.refetch();
        }}
      />
    );
  }
  if (!quiz.data || !section.data) return <Loading text={s.loading} />;
  const question = section.data.groups.flatMap((g) => g.questions).find((q) => q.id === questionId);
  if (!question) return <p className="text-sm text-muted">{s.gone}</p>;
  return (
    <div className="quiz" style={themeStyle(quiz.data)}>
      <QuestionBody question={question} onZoom={ignore} />
      <Answer question={question} />
    </div>
  );
}
