// What one can do in a section of a test (start, answer, skip, repeat…): each one is a step of @qv/quiz, committed.
import {
  answerChoice,
  finish,
  isAnswered,
  next,
  repeatAll,
  repeatWrong,
  restart,
  resume,
  sample,
  selfAssess,
  skip,
  startRound,
  timeOut,
  toCover,
} from '@qv/quiz';
import type { Preferences, QuestionInfo, Round } from '@qv/quiz';
import type { QuizSectionDetail } from '@qv/schema';
import { answerStep } from './entries';
import { chosenIds } from './selection';
import type { Records } from './selection';
import type { QuestionEntry } from './entries';
import { essayActions } from './essayActions';
import type { Commit } from './essayActions';

export type { Commit } from './essayActions';

export function roundActions(o: {
  commit: Commit;
  choose: (p: Preferences) => void;
  current: QuestionEntry | null | undefined;
  infos: Map<string, QuestionInfo>;
  shuffle: boolean;
  round: Round | null;
  saver: { retry: () => void };
  section: QuizSectionDetail;
  records: Records;
  random?: () => number;
}) {
  const { commit, current, infos, shuffle, round, saver, section, records } = o;
  return {
    // With fewer than all, a sample at random of the chosen ones; without «Mezclar», in the order of the test.
    start: (p: Preferences) => {
      const ids = sample(chosenIds(section, p, records), p.count, o.random);
      if (!ids.length) return;
      const r = startRound(
        ids.map((id) => infos.get(id)!),
        { shuffle: p.shuffle, shuffleOptions: p.shuffleOptions, seconds: p.seconds },
      );
      commit(r, { preferences: p });
    },
    /** A round of just these (the ones missed most, the ones not seen), with the cover's choices of order and time. */
    practice: (ids: readonly string[], p: Preferences) => {
      const known = ids.filter((id) => infos.has(id));
      if (!known.length) return;
      const r = startRound(
        known.map((id) => infos.get(id)!),
        { shuffle: p.shuffle, shuffleOptions: p.shuffleOptions, seconds: p.seconds },
      );
      commit(r);
    },
    choose: o.choose,
    resume: () => {
      if (round) commit(resume(round));
    },
    discard: () => {
      commit(null);
    },
    answer: (original: number) => {
      if (!round || !current || isAnswered(round)) return;
      const r = answerChoice(round, current.info, original);
      commit(r, { answer: answerStep(r, current.question.version) });
    },
    selfAssess: (knewIt: boolean) => {
      if (!round || !current || isAnswered(round)) return;
      const r = selfAssess(round, current.info, knewIt);
      commit(r, { answer: answerStep(r, current.question.version) });
    },
    ...essayActions(commit, round, current),
    timeOut: () => {
      if (!round || !current || isAnswered(round)) return;
      const r = timeOut(round, current.info);
      commit(r, { answer: answerStep(r, current.question.version) });
    },
    next: () => {
      if (round) commit(next(round));
    },
    skip: () => {
      if (round) commit(skip(round));
    },
    finishNow: () => {
      if (round) commit(finish(round));
    },
    home: () => {
      if (round) commit(toCover(round));
    },
    restart: () => {
      if (round) commit(restart(round, infos));
    },
    repeatAll: () => {
      if (round) commit(repeatAll(round, infos, { shuffle }));
    },
    repeatWrong: () => {
      const r = round && repeatWrong(round, infos);
      if (r) commit(r);
    },
    retrySaving: () => {
      saver.retry();
    },
  };
}

export type RoundActions = ReturnType<typeof roundActions>;
