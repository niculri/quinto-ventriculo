// SPDX-License-Identifier: AGPL-3.0-or-later
// Portions derived from Anki (https://github.com/ankitects/anki), © Ankitects Pty Ltd and contributors,
// AGPL-3.0-or-later. Modified for El Quinto Ventrículo in 2026.

// Shared state transitions for the study reducer: rebuilding the queue on day rollover, showing the next card,
// emitting numbered commands and attaching toasts.
import {
  buildQueue as buildQueueState,
  describeNextStates,
  nextIn,
  schedulingStates,
  upcomingOf,
  withCutoff,
} from '@qv/srs';
import type { AnswerToday, CardRef } from '@qv/schema/user';
import { rollProgress } from '../rollProgress';
import { cardKey, configsFor, queueInput, timingFor, toRecord } from '../scheduler';
import type { StudyData } from '../scheduler';
import { asNew } from '../session';
import { commandId } from './commands';
import type { Command, CommandId } from './commands';
import type { StudyState, ToastKind } from './state';

type NewCommand = Command extends infer C ? (C extends Command ? Omit<C, 'id'> : never) : never;

export function queueOf(data: StudyData, rootId: string, now: number) {
  const configs = configsFor(data, now);
  return { configs, queue: buildQueueState(queueInput(data, rootId, now, configs)) };
}

/** The id the next command will have. */
export const nextId = (state: StudyState): CommandId =>
  commandId(state.turn.dispatch, state.turn.emitted);

export function emit(state: StudyState, command: NewCommand): StudyState {
  const full = { ...command, id: nextId(state) } as Command;
  const { dispatch, emitted } = state.turn;
  return {
    ...state,
    outbox: [...state.outbox, full],
    turn: { dispatch, emitted: emitted + 1 },
  };
}

export function withToast(state: StudyState, toast: ToastKind): StudyState {
  return {
    ...state,
    toast: { ...toast, id: state.nextToastId },
    nextToastId: state.nextToastId + 1,
  };
}

// A new day: yesterday's answers no longer count against the limits (`carried`, an answer given just now, is today's)
// and buried cards come back. Whatever rebuilds the queue goes through here, or it would hide the change from
// `showNext`, which would then count yesterday's answers against today's limits.
export function withData(
  state: StudyState,
  data: StudyData,
  now: number,
  carried?: AnswerToday,
): StudyState {
  let rolled = data;
  if (timingFor(data.prefs, now).today !== state.queue.today) {
    const { progress, ...rest } = data;
    rolled = {
      ...rest,
      ...(progress ? { progress: rollProgress(progress, data.answers) } : {}),
      answers: carried ? [carried] : [],
    };
  }
  return { ...state, data: rolled, ...queueOf(rolled, state.rootId, now) };
}

export const currentRef = (state: StudyState): CardRef | null => {
  if (!state.shown) return null;
  const { noteGuid, ord, deckId } = state.shown.entry;
  return { noteGuid, ord, deckId };
};

export function showNext(
  state: StudyState,
  now: number,
  carried?: AnswerToday,
  undone?: CardRef,
): StudyState {
  const timing = timingFor(state.data.prefs, now);
  const s = timing.today !== state.queue.today ? withData(state, state.data, now, carried) : state;
  const { queue, entry } = nextIn(withCutoff(s.queue, timing.now), undone);
  if (!entry) return { ...s, queue, now, revealed: false, started: true, shown: null };
  const ahead = upcomingOf(queue, 4).filter((e) => cardKey(e) !== cardKey(entry));
  const row = s.data.rows.get(cardKey(entry));
  const record = toRecord(row, s.data.prefs) ?? asNew(row);
  const config = s.configs.get(entry.deckId)!;
  const states = schedulingStates(entry, record, config, timing);
  const labels = describeNextStates(states, timing.nextDayAt - timing.now, queue.learnAheadSecs);
  return emit(
    {
      ...s,
      queue,
      now,
      revealed: false,
      started: true,
      shown: { entry, states, labels, shownAt: now, capSecs: config.capAnswerTimeToSecs },
    },
    { kind: 'prefetch', entries: ahead },
  );
}
