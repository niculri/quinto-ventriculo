// Tests the guarantees the web leans on in the study reducer: it changes nothing it is given, reads no
// clock and numbers what it asks to save.
import { describe, expect, it, vi } from 'vitest';
import { entriesOf } from '@qv/srs';
import { rollProgress } from '../../rollProgress';
import { cardKey } from '../../scheduler';
import type { StudyData } from '../../scheduler';
import { createStudyState, studyReducer } from '../reducer';
import type { CommandId } from '../commands';
import { commandsNotIn, countsOf, isDone } from '../selectors';
import type { StudyAction, StudyState } from '../state';
import { CommandSaver } from './CommandSaver';
import { deepFreeze } from './freeze';
import { SCENARIOS } from './scenarios';
import { FakeRepository } from './FakeRepository';
import { ReferenceStudySession } from './ReferenceStudySession';

const START = SCENARIOS[0]!;
const AT = START.start;

function opened(scenario = START) {
  const initial = deepFreeze(scenario.data());
  return deepFreeze(
    studyReducer(createStudyState(initial, scenario.rootId, scenario.start), {
      type: 'opened',
      now: scenario.start,
    }),
  );
}

function run(state: StudyState, ...actions: StudyAction[]): StudyState {
  return actions.reduce((s, a) => deepFreeze(studyReducer(s, deepFreeze(a))), state);
}

const reveal = { type: 'reveal' } as const;
const answer = (rating: 1 | 2 | 3 | 4, now = AT): StudyAction => ({ type: 'answer', rating, now });

describe('what the web leans on', () => {
  it('opening looks for the first card, and until then an empty screen is not the end', () => {
    const closed = createStudyState(START.data(), START.rootId, AT);
    expect(closed.shown).toBeNull();
    expect(closed.started).toBe(false);
    const open = opened();
    expect(open.shown).not.toBeNull();
    expect(open.started).toBe(true);
    expect(open.revealed).toBe(false);
  });

  it('what it asks to save is identified by the action’s number and its place in it, and `commandsNotIn` gives the rest', () => {
    const first = opened();
    const state = run(
      first,
      reveal,
      answer(3),
      { type: 'flag', value: 2 },
      { type: 'undo', now: AT },
    );
    // Each action is numbered by the reducer when it comes without a number (opened 1, reveal 2, answer 3…).
    expect(state.outbox.map((c) => c.id)).toEqual(['1.0', '3.0', '3.1', '4.0', '5.0']);
    expect(state.outbox.map((c) => c.kind)).toEqual([
      'prefetch',
      'saveAnswer',
      'prefetch',
      'setFlag',
      'undo',
    ]);
    const [a, b, ...rest] = state.outbox;
    expect(commandsNotIn(state, new Set([a!.id, b!.id])).map((c) => c.id)).toEqual(
      rest.map((c) => c.id),
    );
    expect(commandsNotIn(state, new Set(state.outbox.map((c) => c.id)))).toEqual([]);
  });

  it('an answer carries everything the repository takes but the mark of the card', () => {
    const state = run(opened(), reveal, answer(4));
    const saved = state.outbox.find((c) => c.kind === 'saveAnswer');
    if (saved?.kind !== 'saveAnswer') throw new Error('no answer was asked to be saved');
    const { review } = saved;
    expect(Object.keys(review).sort()).toEqual(
      [
        'bury',
        'buriedUntil',
        'card',
        'cardVersion',
        'durationMs',
        'interval',
        'lastInterval',
        'queueBefore',
        'rBefore',
        'rating',
        'state',
      ].sort(),
    );
    expect(review.rating).toBe(4);
    expect(review.card).toEqual({ ...state.history[0]?.card });
    expect(review.durationMs).toBe(0);
    expect(review.state.reps).toBeGreaterThan(0);
  });

  it('the time of an answer is the `now` of its action, up to the preset’s cap', () => {
    const seconds = 90;
    const slow = run(opened(), reveal, answer(3, AT + seconds * 1000));
    const fast = run(opened(), reveal, answer(3, AT + 2000));
    const duration = (s: StudyState) =>
      s.outbox.flatMap((c) => (c.kind === 'saveAnswer' ? [c.review.durationMs] : []))[0];
    expect(duration(fast)).toBe(2000);
    expect(duration(slow)).toBeLessThanOrEqual(60_000);
    expect(duration(slow)).toBeGreaterThan(2000);
  });

  it('running an action twice on the same state gives equal states, and changes the first one’s outbox not at all', () => {
    const first = run(opened(), reveal);
    const action = deepFreeze(answer(2));
    expect(studyReducer(first, action)).toEqual(studyReducer(first, action));
    expect(first.outbox).toHaveLength(1);
  });

  it('what changes nothing gives back the very same state, so the screen does not draw again', () => {
    const state = opened();
    expect(studyReducer(state, { type: 'tick', now: AT })).toBe(state);
    expect(studyReducer(state, answer(3))).toBe(state);
    const shown = run(state, reveal);
    expect(studyReducer(shown, reveal)).toBe(shown);
    expect(studyReducer(shown, { type: 'toastExpired', id: 99 })).toBe(shown);
    expect(
      studyReducer(shown, { type: 'skipMissing', card: { noteGuid: 'x', ord: 0 }, now: AT }),
    ).toBe(shown);
  });

  it('a toast goes away only when its own number expires, not an older one’s', () => {
    const one = run(opened(), { type: 'undo', now: AT });
    expect(one.toast).toMatchObject({ kind: 'nothingToUndo' });
    const two = run(one, { type: 'undo', now: AT });
    expect(two.toast!.id).toBeGreaterThan(one.toast!.id);
    expect(run(two, { type: 'toastExpired', id: one.toast!.id }).toast).toEqual(two.toast);
    expect(run(two, { type: 'toastExpired', id: two.toast!.id }).toast).toBeNull();
  });

  it('after a failed save the session stops answering, hiding, flagging and undoing, but still shows', () => {
    const answered = run(opened(), reveal, answer(3));
    const stopped = run(answered, { type: 'saveFailed', failure: { kind: 'notSaved' } });
    expect(stopped.failure).toEqual({ kind: 'notSaved' });
    const revealed = run(stopped, reveal);
    expect(run(revealed, answer(3))).toBe(revealed);
    expect(run(revealed, { type: 'hide', action: 'bury_card', now: AT })).toBe(revealed);
    expect(run(revealed, { type: 'flag', value: 1 })).toBe(revealed);
    expect(run(revealed, { type: 'undo', now: AT })).toBe(revealed);
    expect(run(revealed, { type: 'showNext', now: AT }).shown).not.toBeNull();
    const again = run(stopped, { type: 'saveFailed', failure: { kind: 'changedElsewhere' } });
    expect(again.failure).toEqual({ kind: 'changedElsewhere' });
  });

  it('once «Reintentar» saved everything the session takes answers again', () => {
    const stopped = run(opened(), reveal, answer(3), {
      type: 'saveFailed',
      failure: { kind: 'notSaved' },
    });
    const resumed = run(stopped, { type: 'saveResumed' }, reveal, answer(3));
    expect(resumed.failure).toBeNull();
    expect(resumed.answeredInSession).toBe(2);
    expect(studyReducer(resumed, { type: 'saveResumed' })).toBe(resumed);
  });

  it('a card changed elsewhere leaves the session with what could undo it, and the others stay', () => {
    const first = run(opened(), reveal, answer(3));
    const card = first.history[0]!.card;
    const shown = first.shown!.entry;
    const gone = run(first, { type: 'cardChanged', card, now: AT });
    expect(gone.toast).toMatchObject({ kind: 'cardNotSaved' });
    expect(gone.history).toEqual([]);
    expect(gone.data.deck.cards.some((c) => cardKey(c) === cardKey(card))).toBe(false);
    expect(gone.data.deck.cards).toHaveLength(first.data.deck.cards.length - 1);
    expect(cardKey(gone.shown!.entry)).toBe(cardKey(shown));
    expect(gone.shown).toBe(first.shown);
    expect(run(gone, { type: 'undo', now: AT }).toast).toMatchObject({ kind: 'nothingToUndo' });
  });

  it('the card shown changed elsewhere (a learning card answered before): the next one comes', () => {
    const first = run(opened(), reveal);
    const { noteGuid, ord, deckId } = first.shown!.entry;
    const gone = run(first, { type: 'cardChanged', card: { noteGuid, ord, deckId }, now: AT });
    expect(gone.shown && cardKey(gone.shown.entry)).not.toBe(cardKey({ noteGuid, ord }));
    expect(gone.revealed).toBe(false);
  });

  it('a card changed elsewhere before anything is shown: the session looks for its first card', () => {
    const initial = deepFreeze(START.data());
    const unopened = createStudyState(initial, START.rootId, START.start);
    const { noteGuid, ord, deckId } = initial.deck.cards[0]!;
    const changed = { type: 'cardChanged', card: { noteGuid, ord, deckId }, now: AT } as const;
    expect(run(unopened, changed).shown).not.toBeNull();
  });

  it('undoing takes back the answer’s row, its place in the queue and the day’s count', () => {
    const first = opened();
    const shown = first.shown!.entry;
    const answered = run(first, reveal, answer(3));
    expect(answered.data.answers).toHaveLength(first.data.answers.length + 1);
    expect(answered.history).toHaveLength(1);
    const back = run(answered, { type: 'undo', now: AT });
    expect(back.history).toHaveLength(0);
    expect(back.data.answers).toEqual(first.data.answers);
    expect(back.data.rows).toEqual(first.data.rows);
    expect(back.shown?.entry).toEqual(shown);
    expect(back.toast).toMatchObject({ kind: 'undone', action: 'answer' });
  });

  it('an undo the database refused only says so: the session goes on, with nothing to save', () => {
    const back = run(opened(), reveal, answer(3), { type: 'undo', now: AT });
    const refused = run(back, { type: 'undoRefused' });
    expect(refused.toast).toMatchObject({ kind: 'undoRefused' });
    expect(refused.failure).toBeNull();
    expect(refused.outbox).toEqual(back.outbox);
    expect(refused.shown).toEqual(back.shown);
    expect(run(refused, reveal, answer(3)).answeredInSession).toBe(2);
  });

  it('an undo says which command it takes back', () => {
    const state = run(opened(), { type: 'flag', value: 3 }, { type: 'undo', now: AT });
    const [flagged, undone] = state.outbox.filter((c) => c.kind !== 'prefetch');
    expect(undone).toMatchObject({
      kind: 'undo',
      undoes: flagged!.id,
      action: 'flag',
    });
  });

  it('crossing the hour the day turns over empties the answers of the day and brings the buried back', () => {
    const scenario = SCENARIOS[3]!;
    const state = opened(scenario);
    expect(state.data.answers.length).toBeGreaterThan(0);
    const next = run(state, { type: 'hide', action: 'bury_card', now: scenario.start });
    const morning = run(next, { type: 'showNext', now: scenario.start + 20 * 60_000 });
    expect(morning.data.answers).toEqual([]);
    expect(morning.queue.today).toBe(state.queue.today + 1);
    expect(morning.data.progress!.every((p) => p.newToday === 0)).toBe(true);
  });

  it('with no card left it is the end, and a later look finds the card that comes back', () => {
    const scenario = SCENARIOS[5]!;
    let state = opened(scenario);
    let guard = 0;
    while (state.shown && guard++ < 200) {
      state = run(state, { type: 'hide', action: 'suspend_card', now: scenario.start });
    }
    expect(isDone(state)).toBe(true);
    expect(run(state, { type: 'tick', now: scenario.start }).shown).toBeNull();
    const undone = run(state, { type: 'undo', now: scenario.start });
    expect(undone.shown).not.toBeNull();
    expect(isDone(undone)).toBe(false);
  });
});

// The first card, answered «Otra vez», comes due while the second is on screen: undoing the second must not show the
// first, or it seems to go back two (QV-B017).
describe('undoing while a learning card has come due', () => {
  const NEW_CARD_FIRST = SCENARIOS[2]!;
  const LATER = NEW_CARD_FIRST.start + 11 * 60_000;
  const cardOf = (state: StudyState) => cardKey(state.shown!.entry);
  const first = opened(NEW_CARD_FIRST);
  const second = run(first, reveal, answer(1, NEW_CARD_FIRST.start));
  const learning = cardOf(first);

  it.each([
    ['an answer', [reveal, answer(3, LATER)]],
    ['an answer that kept the card learning', [reveal, answer(1, LATER)]],
    ['a burying', [{ type: 'hide', action: 'bury_card', now: LATER }]],
    ['a suspension', [{ type: 'hide', action: 'suspend_card', now: LATER }]],
  ] as [string, StudyAction[]][])('%s brings back its own card, one at a time', (_, doing) => {
    const third = run(second, ...doing);
    expect(cardOf(third)).toBe(learning);
    const undone = run(third, { type: 'undo', now: LATER });
    expect(cardOf(undone)).toBe(cardOf(second));
    expect(cardOf(run(undone, { type: 'undo', now: LATER }))).toBe(learning);
  });

  it('the card brought back can be answered, and then the one that was due comes', () => {
    const undone = run(second, reveal, answer(3, LATER), { type: 'undo', now: LATER });
    const again = run(undone, reveal, answer(3, LATER));
    expect(again.history).toHaveLength(2);
    expect(cardOf(again)).toBe(learning);
    expect(countsOf(again)).toEqual(countsOf(run(second, reveal, answer(3, LATER))));
  });

  it('what is fetched ahead is what comes after the card brought back', () => {
    const undone = run(second, reveal, answer(3, LATER), { type: 'undo', now: LATER });
    const ahead = undone.outbox.at(-1)!;
    if (ahead.kind !== 'prefetch') throw new Error('the last command is not a prefetch');
    expect(cardKey(ahead.entries[0]!)).toBe(learning);
    expect(ahead.entries.map(cardKey)).not.toContain(cardOf(undone));
  });
});

it('undoing a burying whose card no longer has a place in the queue shows the next one', () => {
  const first = opened();
  const { noteGuid, ord } = first.shown!.entry;
  const { data, ...buried } = run(first, { type: 'hide', action: 'bury_card', now: AT });
  const cards = data.deck.cards.filter((c) => c.noteGuid !== noteGuid || c.ord !== ord);
  const gone = { ...buried, data: { ...data, deck: { ...data.deck, cards } } };
  const undone = run(gone, { type: 'undo', now: AT });
  expect(undone.history).toEqual([]);
  expect(undone.shown).not.toBeNull();
  expect(undone.shown!.entry).not.toMatchObject({ noteGuid, ord });
});

describe('a deck with nothing to study', () => {
  it('opening it is already the end, not a screen still waiting for its first card', () => {
    const data = START.data();
    const empty = { ...data, deck: { ...data.deck, cards: [] } };
    const state = deepFreeze(
      studyReducer(createStudyState(empty, START.rootId, AT), { type: 'opened', now: AT }),
    );
    expect(state.shown).toBeNull();
    expect(state.started).toBe(true);
    expect(isDone(state)).toBe(true);
  });
});

describe('the day turning over', () => {
  const scenario = SCENARIOS[3]!;
  const AFTER = scenario.start + 20 * 60_000;
  const before = () => opened(scenario);

  function turnedOver(after: StudyState, first: StudyState) {
    expect(after.queue.today).toBe(first.queue.today + 1);
    expect(after.data.progress!.every((p) => p.newToday === 0)).toBe(true);
  }

  it('rolls the day whatever the first thing done after it is: burying', () => {
    const first = before();
    expect(first.data.answers.length).toBeGreaterThan(0);
    const after = run(first, { type: 'hide', action: 'bury_card', now: AFTER });
    turnedOver(after, first);
    expect(after.data.answers).toEqual([]);
  });

  it('suspending a note', () => {
    const first = before();
    const after = run(first, { type: 'hide', action: 'suspend_note', now: AFTER });
    turnedOver(after, first);
    expect(after.data.answers).toEqual([]);
  });

  it('undoing a burying', () => {
    const first = run(before(), { type: 'hide', action: 'bury_card', now: scenario.start });
    expect(first.data.answers.length).toBeGreaterThan(0);
    const after = run(first, { type: 'undo', now: AFTER });
    turnedOver(after, first);
    expect(after.data.answers).toEqual([]);
  });

  it('skipping a card that is no longer on the site', () => {
    const first = before();
    const after = run(first, { type: 'skipMissing', card: first.shown!.entry, now: AFTER });
    turnedOver(after, first);
    expect(after.data.answers).toEqual([]);
  });

  it('the first answer after it counts for the new day, not the one that ended', () => {
    const first = run(before(), reveal);
    const yesterday = first.data.answers;
    const after = run(first, answer(3, AFTER));
    turnedOver(after, first);
    expect(after.data.answers).toEqual([
      { deckId: first.shown!.entry.deckId, queueBefore: expect.any(String) as string },
    ]);
    expect(yesterday.length).toBeGreaterThan(0);
    expect(after.history.at(-1)).toMatchObject({ kind: 'answer', answer: after.data.answers[0] });
    const back = run(after, { type: 'undo', now: AFTER });
    expect(back.data.answers).toEqual([]);
  });

  it('a new card answered just after it counts against the limit of the new day', () => {
    let first = run(before(), reveal);
    for (let i = 0; i < 60 && first.shown?.entry.kind !== 'new'; i++) {
      first = run(first, answer(3, scenario.start), reveal);
    }
    expect(first.shown?.entry.kind).toBe('new');
    const untouched = run(createStudyState({ ...first.data, answers: [] }, first.rootId, AFTER), {
      type: 'opened',
      now: AFTER,
    });
    const after = run(first, answer(3, AFTER));
    expect(countsOf(untouched).new).toBeGreaterThan(1);
    expect(countsOf(after).new).toBe(countsOf(untouched).new - 1);
    // Yesterday's figures hold what was answered before the cut, not this answer.
    expect(after.data.progress).toEqual(rollProgress(first.data.progress!, first.data.answers));
    const again = run(createStudyState(after.data, after.rootId, AFTER), {
      type: 'opened',
      now: AFTER,
    });
    expect(countsOf(after)).toEqual(countsOf(again));
    expect(entriesOf(after.queue)).toEqual(entriesOf(again.queue));
  });

  it('answering before it keeps counting for the day that is not over', () => {
    const first = run(before(), reveal);
    const after = run(first, answer(3, scenario.start));
    expect(after.queue.today).toBe(first.queue.today);
    expect(after.data.answers).toHaveLength(first.data.answers.length + 1);
  });
});

// The marks of concurrency are filled in by the saving side as each write begins, and put back once the database has
// undone it: a write still going when it is undone must not leave the card's old mark behind (the database would then
// refuse the next answer of that card as «changed elsewhere»).
describe('undoing before what was done is saved', () => {
  interface Doing {
    name: string;
    old: (s: ReferenceStudySession) => void;
    actions: StudyAction[];
  }
  const DOINGS: Doing[] = [
    {
      name: 'an answer',
      old: (s) => {
        s.reveal();
        s.answer(3);
      },
      actions: [reveal, answer(3)],
    },
    { name: 'a flag', old: (s) => s.flag(2), actions: [{ type: 'flag', value: 2 }] },
    {
      name: 'burying the card',
      old: (s) => s.hide('bury_card'),
      actions: [{ type: 'hide', action: 'bury_card', now: AT }],
    },
    {
      name: 'suspending the note',
      old: (s) => s.hide('suspend_note'),
      actions: [{ type: 'hide', action: 'suspend_note', now: AT }],
    },
  ];

  const marksOf = (d: StudyData) =>
    new Map([...d.rows.values()].map((r) => [cardKey(r), r.updatedAt]));

  async function settle(pending: () => number) {
    for (let i = 0; pending() > 0; i++) {
      if (i > 100) throw new Error('the saves did not finish');
      await vi.advanceTimersByTimeAsync(0);
    }
  }

  /** What each side says after doing `doing`, undoing it, and answering the card that comes back. */
  async function afterQuickUndo(doing: Doing, waitFirst: boolean) {
    vi.useFakeTimers({ now: AT, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    try {
      const a = START.data();
      const b = START.data();
      const old = new ReferenceStudySession(
        a,
        START.rootId,
        new FakeRepository([...a.rows.values()], undefined, true),
        undefined,
        [0, 0],
      );
      old.showNext();
      const first = old.shown!.entry;

      let state = studyReducer(createStudyState(b, START.rootId, AT), {
        type: 'opened',
        now: AT,
      });
      const taken = new Set<CommandId>();
      const saver = new CommandSaver(
        new FakeRepository([...b.rows.values()], undefined, true),
        marksOf(b),
        [0, 0],
        (failure) => {
          state = studyReducer(state, { type: 'saveFailed', failure });
        },
        () => undefined,
      );
      const send = (...actions: StudyAction[]) => {
        for (const action of actions) {
          state = studyReducer(state, action);
          for (const c of commandsNotIn(state, taken)) {
            saver.handle(c);
            taken.add(c.id);
          }
        }
      };
      const pending = () => old.pending + saver.pending;

      doing.old(old);
      send(...doing.actions);
      if (waitFirst) await settle(pending);
      old.undo();
      send({ type: 'undo', now: AT });
      await settle(pending);
      expect(old.shown?.entry).toEqual(first);
      expect(state.shown?.entry).toEqual(first);
      old.reveal();
      old.answer(3);
      send(reveal, answer(3));
      await settle(pending);
      return { old: old.failure, now: saver.failure };
    } finally {
      vi.useRealTimers();
    }
  }

  for (const doing of DOINGS) {
    it(`${doing.name} undone after it was saved leaves the card answerable`, async () => {
      expect(await afterQuickUndo(doing, true)).toEqual({ old: null, now: null });
    });

    it(`${doing.name} undone before it was saved leaves the card answerable`, async () => {
      expect(await afterQuickUndo(doing, false)).toEqual({ old: null, now: null });
    });
  }
});

describe('redoing an undone step', () => {
  it('replays an undone answer, bury or flag and clears the stack on a new change', () => {
    let s = run(opened(), { type: 'reveal' }, { type: 'answer', rating: 3, now: AT });
    const afterAnswer = s.shown?.entry.noteGuid;
    s = run(s, { type: 'undo', now: AT });
    expect(s.redoStack).toHaveLength(1);

    s = run(s, { type: 'redo', now: AT });
    expect(s.redoStack).toHaveLength(0);
    expect(s.shown?.entry.noteGuid).toBe(afterAnswer);
    expect(s.toast?.kind).toBe('redone');

    // Redoing when nothing is left on the stack says so.
    const empty = run(s, { type: 'redo', now: AT });
    expect(empty.toast?.kind).toBe('nothingToRedo');

    // Redoing a buried card and a flag.
    let h = run(
      opened(),
      { type: 'hide', action: 'bury_card', now: AT },
      { type: 'undo', now: AT },
    );
    h = run(h, { type: 'redo', now: AT });
    expect(h.toast?.kind).toBe('redone');

    let f = run(opened(), { type: 'flag', value: 2 }, { type: 'undo', now: AT });
    f = run(f, { type: 'redo', now: AT });
    expect(f.toast?.kind).toBe('redone');
    expect(f.data.rows.get(cardKey(f.shown!.entry))?.flag).toBe(2);

    // A new action clears the redo stack.
    const branched = run(
      opened(),
      { type: 'flag', value: 1 },
      { type: 'undo', now: AT },
      { type: 'flag', value: 3 },
    );
    expect(branched.redoStack).toHaveLength(0);
  });

  it('ignores redo on failure, clears on undoRefused, and drops stale redo items', () => {
    const undone = run(opened(), { type: 'flag', value: 1 }, { type: 'undo', now: AT });
    const failed = run(undone, { type: 'saveFailed', failure: { kind: 'notSaved' } });
    expect(run(failed, { type: 'redo', now: AT })).toBe(failed);

    expect(run(undone, { type: 'undoRefused' }).redoStack).toHaveLength(0);

    const changed = run(undone, { type: 'cardChanged', card: undone.shown!.entry, now: AT });
    expect(changed.redoStack).toHaveLength(0);

    const skipped = run(undone, { type: 'skipMissing', card: undone.shown!.entry, now: AT });
    expect(skipped.redoStack).toHaveLength(0);

    // If the shown card no longer matches the redo item (or no card is shown), redo clears the stack.
    const mismatch = run({ ...undone, shown: null }, { type: 'redo', now: AT });
    expect(mismatch.redoStack).toHaveLength(0);
  });
});
