// A finished round's results: score, the repeat buttons, the test's statistics and the wrong answers with the right one.
import { CircleCheck } from 'lucide-react';
import { Link } from 'react-router';
import { essayTotals, resultTitle, score, wrongAnswers } from '@qv/quiz';
import type { Round } from '@qv/quiz';
import { button } from '../../../shared/ui/styles';
import type { QuestionEntry } from '../model/entries';
import { resultsStrings as s } from './strings/Results.strings';
import { Html } from './Html';
import { WrongAnswer } from './WrongAnswer';

function Scoreboard({
  correct,
  wrong,
  percent,
}: {
  correct: number;
  wrong: number;
  percent: number;
}) {
  return (
    <>
      <div className="marcador">
        <div className="mcell g">
          <div className="n">{correct}</div>
          <div className="l">{s.results.right}</div>
        </div>
        <div className="mcell r">
          <div className="n">{wrong}</div>
          <div className="l">{s.results.wrong}</div>
        </div>
        <div className="mcell p">
          <div className="n">{percent}%</div>
          <div className="l">{s.results.percent}</div>
        </div>
      </div>
      <div className="barra" role="img" aria-label={s.results.bar(percent)}>
        <i style={{ width: `${percent}%` }} />
      </div>
    </>
  );
}

function CleanRound() {
  return (
    <div className="fallo limpio">
      <div className="fq">
        <CircleCheck className="size-4 flex-none" aria-hidden="true" />
        {s.results.clean}
      </div>
    </div>
  );
}

export function Results({
  round,
  entries,
  sectionName,
  stats,
  onRepeatAll,
  onRepeatWrong,
  onHome,
  onReport,
}: {
  round: Round;
  entries: Map<string, QuestionEntry>;
  sectionName: string | null;
  /** The statistics of the round's section. */
  stats: string;
  onRepeatAll: () => void;
  onRepeatWrong: () => void;
  onHome: () => void;
  onReport: (entry: QuestionEntry) => void;
}) {
  const result = score(round);
  const wrong = wrongAnswers(round);
  const essays = essayTotals(round, new Map([...entries].map(([id, e]) => [id, e.info])));
  return (
    <section className="wrap wide res" aria-labelledby="quiz-result">
      {/* As every page: the title where the others have it, and its line right under it. */}
      <h1 id="quiz-result">{resultTitle(result.percent)}</h1>
      <p className="res-line mt-1 text-sm text-muted">
        {sectionName ? (
          <>
            <Html html={sectionName} />
            {' · '}
          </>
        ) : null}
        {result.answered}
        {s.results.of}
        {result.total}
        {s.results.answered}
      </p>
      <Scoreboard correct={result.correct} wrong={result.wrong} percent={result.percent} />
      {essays.count ? (
        <p className="mt-3 text-sm text-muted">{s.results.essays(essays.score, essays.points)}</p>
      ) : null}
      <div className="acciones">
        <button type="button" className={`${button.base} ${button.primary}`} onClick={onRepeatAll}>
          {s.results.repeatAll}
        </button>
        {wrong.length ? (
          <button
            type="button"
            className={`${button.base} ${button.secondary}`}
            onClick={onRepeatWrong}
          >
            {s.results.repeatWrong}
          </button>
        ) : null}
        <button type="button" className={`${button.base} ${button.secondary}`} onClick={onHome}>
          {s.results.home}
        </button>
        <Link to={stats} className={`${button.base} ${button.secondary}`}>
          {s.results.stats}
        </Link>
      </div>
      <div className="repaso">
        {wrong.length ? (
          <>
            <h2>
              {s.results.toReview}
              {wrong.length})
            </h2>
            {wrong.map((a) => (
              <WrongAnswer
                key={a.position}
                entry={entries.get(a.questionId)!}
                chosen={a.chosen}
                score={a.score}
                onReport={onReport}
              />
            ))}
          </>
        ) : (
          <CleanRound />
        )}
      </div>
    </section>
  );
}
