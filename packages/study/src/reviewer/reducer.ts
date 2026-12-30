// SPDX-License-Identifier: AGPL-3.0-or-later
// Portions derived from Anki (https://github.com/ankitects/anki), © Ankitects Pty Ltd and contributors,
// AGPL-3.0-or-later. Modified for El Quinto Ventrículo in 2026.

// A study session as a reducer (Anki's reviewer); the writes it asks for are listed in `outbox`. It never reads the
// clock: every action brings its `now` (ms).
import { answerCard, answeredIn, moveToFrontIn, retrievability, undoIn } from '@qv/srs';
import type { Rating } from '@qv/srs';
import type { AnswerToday, CardRef, StoredCard } from '@qv/schema/user';
import {
  QUEUE_NAMES,
  cardKey,
  siblingsOf,
  siblingsToBury,
  timingFor,
  toRecord,
  toStateFields,
} from '../scheduler';
import type { StudyData } from '../scheduler';
import { asNew, blankRow } from '../session';
import type { HideAction } from '../session';
import {
  actionOf,
  dropCard,
  restoreRows,
  snapshotRows,
  toRedoItem,
  withRows,
  withoutLastAnswer,
} from './history';
import { answerDurationMs } from './state';
import { currentRef, emit, nextId, queueOf, showNext, withData, withToast } from './step';
import type { StudyAction, StudyState, ToastKind } from './state';

/** The session of a deck as it opens, before it looks for its first card (`opened`). */
export function createStudyState(initial: StudyData, rootId: string, now: number): StudyState {
  const data: StudyData = {
    ...initial,
    rows: new Map(initial.rows),
    answers: [...initial.answers],
  };
  return {
    rootId,
    data,
    ...queueOf(data, rootId, now),
    shown: null,
    revealed: false,
    started: false,
    now,
    toast: null,
    history: [],
    redoStack: [],
    answeredInSession: 0,
    failure: null,
    outbox: [],
    turn: { dispatch: 0, emitted: 0 },
    nextToastId: 1,
  };
}

export function studyReducer(state: StudyState, action: StudyAction): StudyState {
  const turned: StudyState = {
    ...state,
    turn: { dispatch: action.dispatch ?? state.turn.dispatch + 1, emitted: 0 },
  };
  const next = reduce(turned, action);
  return next === turned ? state : next;
}

function reduce(state: StudyState, action: StudyAction): StudyState {
  switch (action.type) {
    case 'opened':
    case 'showNext':
      return showNext(state, action.now);
    case 'tick':
      return state.shown ? state : showNext(state, action.now);
    case 'reveal':
      return !state.shown || state.revealed ? state : { ...state, revealed: true };
    case 'answer':
      return answer(state, action.rating, action.now);
    case 'hide':
      return hide(state, action.action, action.now);
    case 'flag':
      return flag(state, action.value);
    case 'undo':
      return undo(state, action.now);
    case 'redo':
      return redo(state, action.now);
    case 'skipMissing':
      return skipMissing(state, action.card, action.now);
    case 'toastExpired':
      return state.toast?.id === action.id ? { ...state, toast: null } : state;
    case 'saveFailed':
      return { ...state, failure: action.failure };
    case 'saveResumed':
      return state.failure ? { ...state, failure: null } : state;
    case 'cardChanged':
      return cardChanged(state, action.card, action.now);
    case 'undoRefused':
      return withToast({ ...state, redoStack: [] }, { kind: 'undoRefused' });
  }
}

function answer(state: StudyState, rating: Rating, now: number, preserveRedo = false): StudyState {
  const ref = currentRef(state);
  if (!ref || !state.revealed || state.failure) return state;
  const { data, configs } = state;
  const { states, shownAt } = state.shown!;
  const key = cardKey(ref);
  const timing = timingFor(data.prefs, now);
  const config = configs.get(ref.deckId)!;
  const prev = data.rows.get(key);
  const record = toRecord(prev, data.prefs) ?? asNew(prev);
  // FSRS's predicted recall just before the answer, saved for calibrating it later (null for a new card).
  const rBefore =
    record.stability !== null && record.difficulty !== null && record.lastReview !== null
      ? retrievability(
          config.fsrsParams,
          { stability: record.stability, difficulty: record.difficulty },
          Math.max(0, now / 1000 - record.lastReview) / 86_400,
        )
      : null;
  const cardVersion =
    data.deck.cards.find((c) => c.noteGuid === ref.noteGuid && c.ord === ref.ord)?.version ?? null;
  const result = answerCard(ref, record, rating, config, timing, {}, states);
  const bury = siblingsToBury(data, ref, record.queue, config, now);
  const buriedUntil = new Date(timing.nextDayAt * 1000).toISOString();
  const before = snapshotRows(data.rows, [ref, ...bury]);

  const fields = toStateFields(result.card, data.prefs, {
    suspended: (prev?.suspended ?? false) || result.suspend,
    leech: (prev?.leech ?? false) || result.leech,
  });
  const changed: StoredCard[] = [{ ...(prev ?? blankRow(ref)), ...fields, deckId: ref.deckId }];
  for (const b of bury) {
    changed.push({ ...(data.rows.get(cardKey(b)) ?? blankRow(b)), buriedUntil });
  }
  const answered: AnswerToday = { deckId: ref.deckId, queueBefore: QUEUE_NAMES[record.queue] };
  // The first answer after the day turned over is today's: `showNext` adds it once it has rolled the day.
  const newDay = timing.today !== state.queue.today;
  // A card the answer suspends (a leech) does not come back today.
  const { queue, update } = answeredIn(
    state.queue,
    ref,
    result.suspend ? { ...result.card, queue: 'review' } : result.card,
    timing,
  );
  const id = nextId(state);
  const durationMs = answerDurationMs(now, shownAt, config.capAnswerTimeToSecs);
  let next = emit(
    {
      ...state,
      data: {
        ...data,
        rows: withRows(data.rows, changed),
        answers: newDay ? data.answers : [...data.answers, answered],
      },
      queue,
      history: [
        ...state.history,
        {
          kind: 'answer',
          id,
          card: ref,
          rating,
          before,
          update,
          queueToday: state.queue.today,
          answer: answered,
        },
      ],
      redoStack: preserveRedo ? state.redoStack : [],
      answeredInSession: state.answeredInSession + 1,
    },
    {
      kind: 'saveAnswer',
      review: {
        card: ref,
        rating,
        queueBefore: answered.queueBefore,
        interval: result.log.interval,
        lastInterval: result.log.lastInterval,
        durationMs,
        rBefore:
          rBefore !== null && Number.isFinite(rBefore) ? Math.round(rBefore * 1e4) / 1e4 : null,
        cardVersion,
        state: fields,
        bury,
        buriedUntil: bury.length ? buriedUntil : null,
      },
    },
  );
  // In simple mode a leech is only noted down: nothing is suspended by itself, and nothing to explain.
  if (result.leech && data.prefs.fullAnki) {
    next = withToast(next, { kind: result.suspend ? 'leechSuspended' : 'leech' });
  }
  return showNext(next, now, newDay ? answered : undefined);
}

function hide(
  state: StudyState,
  action: HideAction,
  now: number,
  preserveRedo = false,
): StudyState {
  const ref = currentRef(state);
  if (!ref || state.failure) return state;
  const { data } = state;
  const note = action.endsWith('note');
  const bury = action.startsWith('bury');
  const cards = note ? [ref, ...siblingsOf(data.deck, ref)] : [ref];
  // Anki does not bury a suspended card.
  const targets = bury ? cards.filter((c) => !data.rows.get(cardKey(c))?.suspended) : cards;
  const until = new Date(timingFor(data.prefs, now).nextDayAt * 1000);
  const before = snapshotRows(data.rows, targets);
  const changed = targets.map((c): StoredCard => {
    const row = data.rows.get(cardKey(c)) ?? blankRow(c);
    return bury
      ? { ...row, buriedUntil: until.toISOString() }
      : { ...row, suspended: true, buriedUntil: null };
  });
  const id = nextId(state);
  const saved = emit(
    {
      ...state,
      data: { ...data, rows: withRows(data.rows, changed) },
      history: [...state.history, { kind: 'hide', id, action, card: ref, before }],
      redoStack: preserveRedo ? state.redoStack : [],
    },
    bury
      ? { kind: 'bury', cards: targets, untilMs: until.getTime(), note }
      : { kind: 'suspend', cards: targets, note },
  );
  const toast: ToastKind = data.prefs.fullAnki
    ? { kind: 'hidden', action }
    : { kind: bury ? 'skipped' : 'neverAgain' };
  const rebuilt = withData(withToast(saved, toast), saved.data, now);
  return showNext(rebuilt, now);
}

function flag(state: StudyState, value: number, preserveRedo = false): StudyState {
  const ref = currentRef(state);
  if (!ref || state.failure) return state;
  const { data } = state;
  const row = data.rows.get(cardKey(ref)) ?? blankRow(ref);
  const next = row.flag === value ? 0 : value;
  const before = snapshotRows(data.rows, [ref]);
  const id = nextId(state);
  return emit(
    {
      ...state,
      data: { ...data, rows: withRows(data.rows, [{ ...row, flag: next }]) },
      history: [...state.history, { kind: 'flag', id, card: ref, value, before }],
      redoStack: preserveRedo ? state.redoStack : [],
    },
    { kind: 'setFlag', card: ref, flag: next },
  );
}

function undo(state: StudyState, now: number): StudyState {
  if (state.failure) return state;
  const item = state.history.at(-1);
  if (!item) return withToast(state, { kind: 'nothingToUndo' });
  let data: StudyData = { ...state.data, rows: restoreRows(state.data.rows, item.before) };
  let s: StudyState = {
    ...state,
    history: state.history.slice(0, -1),
    redoStack: [...state.redoStack, toRedoItem(item)],
  };
  if (item.kind === 'answer') {
    data = { ...data, answers: withoutLastAnswer(data.answers, item.answer) };
    if (s.queue.today === item.queueToday) s = { ...s, data, queue: undoIn(s.queue, item.update) };
    else {
      s = withData(s, data, now);
      /* v8 ignore next -- the undone card was just restored to data.rows */
      s = { ...s, queue: moveToFrontIn(s.queue, item.card) ?? s.queue };
    }
  } else if (item.kind === 'hide') {
    s = withData(s, data, now);
    s = { ...s, queue: moveToFrontIn(s.queue, item.card) ?? s.queue };
  } else {
    s = { ...s, data };
  }
  const action = actionOf(item);
  s = withToast(emit(s, { kind: 'undo', undoes: item.id, action, card: item.card }), {
    kind: 'undone',
    action,
  });
  return action === 'flag' ? s : showNext(s, now, undefined, item.card);
}

function redo(state: StudyState, now: number): StudyState {
  if (state.failure) return state;
  const item = state.redoStack.at(-1);
  if (!item) return withToast(state, { kind: 'nothingToRedo' });
  if (!state.shown || cardKey(state.shown.entry) !== cardKey(item.card)) {
    return { ...state, redoStack: [] };
  }
  const prepared: StudyState = { ...state, redoStack: state.redoStack.slice(0, -1) };
  const next =
    item.kind === 'answer'
      ? answer({ ...prepared, revealed: true }, item.rating, now, true)
      : item.kind === 'hide'
        ? hide(prepared, item.action, now, true)
        : flag(prepared, item.value, true);
  return withToast(next, { kind: 'redone', action: actionOf(item) });
}

// Its answer was not saved: the card leaves the session, with what could undo it, and the card shown stays shown.
function cardChanged(state: StudyState, card: CardRef, now: number): StudyState {
  const key = cardKey(card);
  const { deck } = state.data;
  const cards = deck.cards.filter((c) => cardKey(c) !== key);
  const s = withData(
    withToast(
      {
        ...state,
        history: dropCard(state.history, key),
        redoStack: dropCard(state.redoStack, key),
      },
      { kind: 'cardNotSaved' },
    ),
    { ...state.data, deck: { ...deck, cards } },
    now,
  );
  const shown = currentRef(state);
  const queue = shown && cardKey(shown) !== key ? moveToFrontIn(s.queue, shown) : null;
  return queue ? { ...s, queue } : showNext(s, now);
}

// Nothing is written: if the card comes back to the site, its progress goes on from where it was.
function skipMissing(
  state: StudyState,
  card: Pick<CardRef, 'noteGuid' | 'ord'>,
  now: number,
): StudyState {
  const entry = state.shown?.entry;
  if (entry?.noteGuid !== card.noteGuid || entry.ord !== card.ord) return state;
  const key = cardKey(card);
  const { deck } = state.data;
  const cards = deck.cards.filter((c) => cardKey(c) !== key);
  return showNext(
    withData(
      { ...state, redoStack: dropCard(state.redoStack, key) },
      { ...state.data, deck: { ...deck, cards } },
      now,
    ),
    now,
  );
}
