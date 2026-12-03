// What one can do with an essay on screen: write, show the rubric, mark its criteria (a draft, kept in the browser) and
// confirm them (its answer, saved as a step).
import { answerEssay, draftOf, editDraft, isAnswered } from '@qv/quiz';
import type { EssayDraft, Preferences, Round } from '@qv/quiz';
import type { AnswerInfo } from '@qv/schema/user';
import { answerStep } from './entries';
import type { QuestionEntry } from './entries';
import { toggled } from './rubric';

/** `draft`: only an essay's draft changed, which stays in the browser and is not saved as a step. */
export type Commit = (
  round: Round | null,
  extra?: { preferences?: Preferences; answer?: AnswerInfo; draft?: boolean },
) => void;

export function essayActions(
  commit: Commit,
  round: Round | null,
  current: QuestionEntry | null | undefined,
) {
  return {
    /** What is written in the essay on screen, the rubric shown, or its criteria marked before confirming. */
    draft: (change: Partial<EssayDraft>) => {
      if (round && current) commit(editDraft(round, current.info, change), { draft: true });
    },
    toggleCriterion: (id: string) => {
      if (!round || !current || isAnswered(round)) return;
      const draft = draftOf(round, current.info.id);
      if (!draft.revealed) return;
      commit(editDraft(round, current.info, { criteria: toggled(draft.criteria, id) }), {
        draft: true,
      });
    },
    /** The criteria marked, confirmed: the essay's answer. */
    answerEssay: () => {
      if (!round || !current?.info.essay || isAnswered(round)) return;
      const r = answerEssay(round, current.info, draftOf(round, current.info.id).criteria);
      commit(r, { answer: answerStep(r, current.question.version) });
    },
  };
}
