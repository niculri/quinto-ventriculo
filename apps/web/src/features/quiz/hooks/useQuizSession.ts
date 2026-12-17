// Plays one section of a test: the cover's choices, what the student did with each question, the round and its
// actions, each step saved in the background.
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  currentQuestionId,
  restoreDrafts,
  restorePreferences,
  restoreRound,
  toCover,
  withoutDrafts,
} from '@qv/quiz';
import type { Preferences, Round } from '@qv/quiz';
import type { QuizSectionDetail } from '@qv/schema';
import { heatmapKeys } from '../../stats/api/queries';
import { useQuizRepository } from '../api/context';
import { keepDrafts, readDrafts } from '../api/drafts';
import { quizKeys } from '../api/queries';
import type { AnswerInfo, SavedQuiz, SavedSection } from '../api/repository';
import { leavesAtOnce } from '../api/StepSaver';
import { questionIndex, roundInfo } from '../model/entries';
import { movedAnswers } from '../model/movedAnswers';
import { questionRecords } from '../model/records';
import type { QuestionEntry } from '../model/entries';
import { roundActions } from '../model/roundActions';
import { useQuestionStatus } from './useQuizData';
import { useStepSaver } from './useStepSaver';

const infosOf = (entries: ReadonlyMap<string, QuestionEntry>) =>
  new Map([...entries].map(([id, e]) => [id, e.info] as const));

/**
 * What the section opens with: the saved choices and round (with what this browser kept of its essays), or the topics
 * the page asks for, and the cover if so.
 */
function initialState(
  quizId: string,
  section: QuizSectionDetail,
  saved: SavedSection | undefined,
  showCover: boolean,
  topics: readonly string[] | null | undefined,
  unitIds: readonly string[],
) {
  const groupIds = section.groups.map((g) => g.id);
  let preferences = restorePreferences(saved?.preferences, groupIds, unitIds);
  const chosen = groupIds.filter((g) => topics?.includes(g));
  if (chosen.length) preferences = { ...preferences, groups: chosen };
  const infos = infosOf(questionIndex(section));
  let round = restoreRound(saved?.round, infos);
  // A round restored with a new id takes its answers with it, along with its first step saved.
  const moved = movedAnswers(saved?.round, round);
  const moving = round && moved ? { roundId: round.id, moved } : null;
  if (round) round = restoreDrafts(round, readDrafts(quizId, section.sectionId), infos);
  if (round && (showCover || chosen.length) && round.screen !== 'cover') {
    round = toCover(round);
  }
  return { preferences, round, moving };
}

export function useQuizSession(options: {
  quizId: string;
  section: QuizSectionDetail;
  saved: SavedSection | undefined;
  showCover: boolean;
  topics?: readonly string[] | null;
  unitIds?: readonly string[];
}) {
  const { quizId, section, saved, showCover, topics, unitIds = [] } = options;
  const repository = useQuizRepository();
  const queryClient = useQueryClient();
  const [state, setState] = useState(() =>
    initialState(quizId, section, saved, showCover, topics, unitIds),
  );
  const status = useQuestionStatus(quizId);
  const { saver, status: saveStatus } = useStepSaver(repository);
  const entries = questionIndex(section);
  const infos = infosOf(entries);

  const commit = (
    round: Round | null,
    // `choice`: only the cover's choices changed; the round, as it is, is not marked as played.
    extra: {
      preferences?: Preferences;
      answer?: AnswerInfo;
      choice?: boolean;
      draft?: boolean;
    } = {},
  ) => {
    const info = round && !extra.choice && !extra.draft ? roundInfo(round) : null;
    const moving = state.moving;
    const moved = moving && info?.id === moving.roundId ? moving.moved : undefined;
    setState((s) => ({
      preferences: extra.preferences ?? s.preferences,
      round,
      moving: moved ? null : s.moving,
    }));
    keepDrafts(quizId, section.sectionId, round);
    if (extra.draft) return;
    // What the student writes never leaves this browser.
    const saved = round && withoutDrafts(round);
    const finishing = !!round?.finished && !state.round?.finished;
    saver.push(
      {
        quizId,
        sectionId: section.sectionId,
        round: saved,
        ...(extra.preferences ? { preferences: extra.preferences } : {}),
        ...(info ? { roundInfo: info } : {}),
        ...(extra.answer ? { answer: extra.answer } : {}),
        ...(moved ? { moved } : {}),
      },
      { now: leavesAtOnce(state.round, round, !!extra.preferences) },
    );
    // Once saved, what reads it again: «Días de estudio» and each question's record after an answer, and the
    // section's history (the cover's last finished round) when the round ends.
    const stale = [
      ...(extra.answer ? [heatmapKeys.all, quizKeys.status(quizId)] : []),
      ...(finishing ? [quizKeys.history(quizId, section.sectionId)] : []),
    ];
    void saver
      .whenSaved()
      .then(() =>
        Promise.all(stale.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
      );
    queryClient.setQueryData<SavedQuiz>(quizKeys.saved(quizId), (old) => ({
      ...old,
      [section.sectionId]: {
        // v8 ignore next: a commit without preferences follows a round of this section, which the cache holds.
        preferences: extra.preferences ?? old?.[section.sectionId]?.preferences ?? {},
        round: saved,
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  const { round, preferences } = state;
  const records = status.data
    ? questionRecords(
        status.data,
        section.groups.flatMap((g) => g.questions),
      )
    : null;
  const current = round && round.screen !== 'cover' ? entries.get(currentQuestionId(round)) : null;

  const actions = roundActions({
    commit,
    // Saved at once, so the choices are there after reloading.
    choose: (p: Preferences) => commit(round, { preferences: p, choice: true }),
    current,
    infos,
    shuffle: preferences.shuffle,
    round,
    saver,
    section,
    records,
  });

  return { round, preferences, current, entries, actions, records, saving: saveStatus };
}
