// How a study session saves the reducer's commands: in order, made again until they get an answer, held after a
// refusal until «Reintentar»; an answer to a card changed elsewhere is left out, and an undo names what it takes back.
import { cardKey, touchedBy } from '@qv/study';
import type { Command, CommandId, SaveFailure } from '@qv/study';
import type { QueueEntry } from '@qv/srs';
import { CardChangedError, ConnectionError, UndoRefusedError } from '../../progress/api/repository';
import type {
  CardRef,
  ReviewInput,
  StoredCard,
  StudyRepository,
  UndoExpected,
} from '../../progress/api/repository';

/** With this many changes waiting for the connection, no other is taken: what a closed tab would lose stays small. */
const UNSAVED_MAX = 30;
/** How long signing out waits for study saves still in flight before closing the session. */
const SIGN_OUT_WAIT_MS = 3000;

const SESSION_CHANGED = new Error('session changed');
let activeOwner: string | null = null;
const unsettled = new Set<SaveQueue>();
/** What a session does on leaving after its saves (its priorities, reading the figures again): a new one waits too. */
const leaving = new Set<Promise<unknown>>();

type SaveAnswerCommand = Extract<Command, { kind: 'saveAnswer' }>;

/** A write; `again` tells it it may already have been done. */
type Write = (again: boolean) => Promise<unknown>;

/** What the session hears from its saves. */
export interface SaveEvents {
  onFailure: (failure: SaveFailure) => void;
  onPrefetch: (entries: readonly QueueEntry[]) => void;
  onUndoRefused: () => void;
  /** An answer was not saved because its card changed in another tab or device; the others go on. */
  onCardChanged: (card: CardRef) => void;
  /** «Reintentar» saved everything that was held. */
  onResumed: () => void;
}

/**
 * Settles once every study session of this tab has written what it had to (or was refused); null when none has
 * anything left. A session left without a connection goes on saving: a new one must not read the cards before.
 */
export function earlierSaves(): Promise<unknown> | null {
  const all = [...[...unsettled].map((queue) => queue.saved()), ...leaving];
  return all.length ? Promise.all(all) : null;
}

/** Tracks the signed-in user so retries from an earlier account stop instead of writing into another student's session. */
export function setStudyOwner(userId: string | null): void {
  if (activeOwner === userId) return;
  activeOwner = userId;
  for (const queue of unsettled) queue.abortIfOwnerChanged();
}

export const hasWaitingSaves = () => unsettled.size > 0 || leaving.size > 0;

export async function beforeStudySignOut(): Promise<void> {
  const wait = earlierSaves();
  if (!wait) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([wait, new Promise<void>((r) => (timer = setTimeout(r, SIGN_OUT_WAIT_MS)))]);
  clearTimeout(timer);
}

export function waitOnLeaving(exit: Promise<unknown>): void {
  const settled = exit.catch(() => undefined).finally(() => leaving.delete(settled));
  leaving.add(settled);
}

export class SaveQueue {
  failure: SaveFailure | null = null;
  pending = 0;
  /** Whether the write in turn got no answer and waits to be made again. */
  waiting = false;
  private wake: (() => void) | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private readonly listeners = new Set<() => void>();
  /** The marks of the cards a command changed, as they were when its write began: an undo puts them back. */
  private readonly before = new Map<CommandId, Map<string, string | null>>();
  /** The database's id of each answer saved, so an undo can say which one it takes back. */
  private readonly actionIds = new Map<CommandId, string>();
  private readonly stamps: Map<string, string | null>;
  /** The writes not made since a refusal, in order; `tried` marks the one refused. */
  private held: { write: Write; tried: boolean }[] = [];
  private answersLeft = 0;
  /** Answers already in the database (or left out): a write made again after a refusal does not save them twice. */
  private readonly recorded = new Set<CommandId>();
  /** Cards changed elsewhere, and the answers to them left out (an undo of one has nothing to take back). */
  private readonly changedCards = new Set<string>();
  private readonly leftOut = new Set<CommandId>();
  private readonly owner: string | null = activeOwner;

  constructor(
    private readonly repository: StudyRepository,
    marks: ReadonlyMap<string, string | null>,
    private readonly retryDelaysMs: readonly number[],
    private readonly events: SaveEvents,
  ) {
    this.stamps = new Map(marks);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  saved(): Promise<unknown> {
    return this.chain;
  }

  /** Wakes a paused retry if the session changed so it stops and releases beforeunload. */
  abortIfOwnerChanged(): void {
    if (this.owner !== null && activeOwner !== this.owner) this.wake?.();
  }

  /** How many changes wait for the connection to come back: 0 while it works. */
  get unsaved(): number {
    return this.waiting ? this.pending : 0;
  }

  get full(): boolean {
    return this.unsaved >= UNSAVED_MAX;
  }

  /** How many answers are not in the database yet: after a refusal, the ones «Reintentar» would save. */
  get notSaved(): number {
    return this.answersLeft;
  }

  /** Whether closing the tab would lose something: a write still going, or what a refusal holds. */
  get unfinished(): boolean {
    return this.pending > 0 || this.held.length > 0;
  }

  /** «Volver a cargar»: what was held is given up, as the notice said, and the browser does not ask again. */
  discard = () => {
    this.changed(() => {
      this.held = [];
      this.answersLeft = 0;
    });
  };

  /** After a refusal, everything held is written again, in order, the refused write first. */
  retry = () => {
    if (!this.failure) return;
    const held = this.held;
    this.held = [];
    this.failure = null;
    for (const { write, tried } of held) this.enqueue(write, tried);
    void this.chain.then(() => {
      if (!this.failure) this.events.onResumed();
    });
  };

  /** The connection may be back: the write that waits is made now. */
  retryNow = () => {
    this.wake?.();
  };

  handle(command: Command) {
    const { repository, stamps } = this;
    switch (command.kind) {
      case 'prefetch':
        this.events.onPrefetch(command.entries);
        return;
      case 'saveAnswer':
        this.changed(() => this.answersLeft++);
        this.enqueue(async (again) => {
          if (!this.recorded.has(command.id)) await this.record(command, again);
          if (command.review.bury.length) await this.refresh(command.review.bury);
        });
        return;
      case 'bury':
        this.enqueue(async (again) => {
          this.remember(command);
          await this.change(
            command.cards,
            () => repository.bury([...command.cards], new Date(command.untilMs), command.note),
            (row) => row.buriedUntil !== null,
            again,
          );
        });
        return;
      case 'suspend':
        this.enqueue(async (again) => {
          this.remember(command);
          await this.change(
            command.cards,
            () => repository.suspend([...command.cards], command.note),
            (row) => row.suspended,
            again,
          );
        });
        return;
      case 'setFlag':
        this.enqueue(async (again) => {
          this.remember(command);
          await this.change(
            [command.card],
            () => repository.setFlag(command.card, command.flag),
            (row) => row.flag === command.flag,
            again,
          );
        });
        return;
      case 'undo':
        this.enqueue(async (again) => {
          if (this.leftOut.has(command.undoes)) return;
          const actionId = this.actionIds.get(command.undoes);
          const marks = this.before.get(command.undoes);
          const expected = {
            ...command.card,
            action: command.action,
            ...(actionId === undefined ? {} : { actionId }),
          };
          const before = marks?.get(cardKey(command.card));
          try {
            await this.reach((retry) => undo(repository, expected, before, retry), again);
          } catch (e) {
            // Another tab or device acted after it: nothing was undone, so the marks stay as they are.
            if (!(e instanceof UndoRefusedError)) throw e;
            this.forget(command.undoes);
            this.events.onUndoRefused();
            return;
          }
          this.forget(command.undoes);
          // The database gives the card back its old mark: put it back here only now, or the end of the write
          // being undone would overwrite it.
          for (const [k, stamp] of marks ?? []) stamps.set(k, stamp);
        });
    }
  }

  // A card changed in another tab or device refuses this answer and the ones after it: they are left out, the
  // session hears it once, and the other cards go on being saved.
  private async record(command: SaveAnswerCommand, again: boolean) {
    const key = cardKey(command.review.card);
    if (this.changedCards.has(key)) {
      this.leftOut.add(command.id);
    } else {
      this.remember(command);
      const input = { ...command.review, expectedUpdatedAt: this.stamps.get(key) ?? null };
      try {
        const actionId = await this.reach(
          (retry) => saveAnswer(this.repository, this.stamps, input, key, retry),
          again,
        );
        if (actionId !== undefined) this.actionIds.set(command.id, actionId);
      } catch (e) {
        if (!(e instanceof CardChangedError)) throw e;
        this.changedCards.add(key);
        this.leftOut.add(command.id);
        this.events.onCardChanged(command.review.card);
      }
    }
    this.recorded.add(command.id);
    this.changed(() => this.answersLeft--);
  }

  private forget(id: CommandId) {
    this.before.delete(id);
    this.actionIds.delete(id);
  }

  private remember(command: Command) {
    const kept = new Map<string, string | null>();
    for (const r of touchedBy(command)) kept.set(cardKey(r), this.stamps.get(cardKey(r)) ?? null);
    this.before.set(command.id, kept);
  }

  private refresh(cards: readonly CardRef[]) {
    return this.reach(() => refreshStamps(this.repository, this.stamps, deckIdsOf(cards)));
  }

  // A change to some cards, and their marks read again. Asked again it is not made twice (it would be two actions to
  // undo): it reached the database if one of the cards left the mark it had and shows the change (`done`).
  private async change(
    cards: readonly CardRef[],
    write: () => Promise<void>,
    done: (row: StoredCard) => boolean,
    tried: boolean,
  ) {
    await this.reach(async (again) => {
      if (again) {
        const rows = await this.repository.cards(deckIdsOf(cards));
        const keys = new Set(cards.map(cardKey));
        const moved = (row: StoredCard) =>
          keys.has(cardKey(row)) && row.updatedAt !== (this.stamps.get(cardKey(row)) ?? null);
        if (rows.some((row) => moved(row) && done(row))) return;
      }
      await write();
    }, tried);
    await this.refresh(cards);
  }

  // A request that got no answer is made again for as long as it takes, each time after a longer wait, and nothing
  // after it is written meanwhile. `again` tells the request it may already have been done (`tried`: it was refused
  // before «Reintentar»).
  private async reach<T>(request: (again: boolean) => Promise<T>, tried = false): Promise<T> {
    const checkOwner = () => {
      if (this.owner === null || activeOwner === this.owner) return;
      this.setWaiting(false);
      throw SESSION_CHANGED;
    };
    for (let attempt = 0; ; attempt++) {
      checkOwner();
      try {
        const result = await request(tried || attempt > 0);
        this.setWaiting(false);
        return result;
      } catch (e) {
        if (!(e instanceof ConnectionError)) {
          this.setWaiting(false);
          throw e;
        }
        checkOwner();
        this.setWaiting(true);
        await this.pause(attempt);
      }
    }
  }

  private pause(attempt: number): Promise<void> {
    const delay = this.retryDelaysMs[Math.min(attempt, this.retryDelaysMs.length - 1)];
    return new Promise((resolve) => {
      const go = () => {
        clearTimeout(timer);
        this.wake = null;
        resolve();
      };
      const timer = setTimeout(go, delay);
      this.wake = go;
    });
  }

  private setWaiting(waiting: boolean) {
    if (this.waiting !== waiting) this.changed(() => (this.waiting = waiting));
  }

  private enqueue(write: Write, tried = false) {
    unsettled.add(this);
    this.changed(() => this.pending++);
    this.chain = this.chain
      .then(() => this.run(write, tried))
      .finally(() => {
        this.changed(() => this.pending--);
        if (this.pending === 0) unsettled.delete(this);
      });
  }

  // After a refusal nothing is written: each write is held, in order, for «Reintentar».
  private async run(write: Write, tried: boolean) {
    if (this.failure) {
      this.held.push({ write, tried: false });
      return;
    }
    try {
      await write(tried);
    } catch (e) {
      if (e === SESSION_CHANGED) return;
      this.held.push({ write, tried: true });
      this.failure = failureOf(e);
      this.events.onFailure(this.failure);
    }
  }

  private changed(update: () => void) {
    update();
    this.listeners.forEach((l) => l());
  }
}

const deckIdsOf = (cards: readonly CardRef[]) => cards.map((c) => c.deckId);

const failureOf = (e: unknown): SaveFailure =>
  e instanceof CardChangedError
    ? { kind: 'changedElsewhere' }
    : e instanceof Error && e.message.startsWith('No se pudo')
      ? { kind: 'message', message: e.message }
      : { kind: 'notSaved' };

// Asking again cannot save an answer twice: the database takes it only if the card is as it was shown, and finding it
// changed by this very answer counts as saved (without the answer's id then). Gives that id.
async function saveAnswer(
  repository: StudyRepository,
  stamps: Map<string, string | null>,
  input: ReviewInput,
  key: string,
  again: boolean,
): Promise<string | undefined> {
  try {
    const saved = await repository.recordReview(input);
    stamps.set(key, saved.updatedAt);
    return saved.actionId;
  } catch (e) {
    if (!again || !(e instanceof CardChangedError)) throw e;
    const rows = await repository.cards([input.card.deckId]);
    const row = rows.find((r) => cardKey(r) === key);
    if (row?.lastReview !== input.state.lastReview || row.reps !== input.state.reps) throw e;
    stamps.set(key, row.updatedAt);
    return undefined;
  }
}

// Asking again cannot undo twice, nor take back the action before it (the same one on the same card looks alike to
// the database): the card back at the mark it had before (`before`; none when this queue did not write it) is undone.
async function undo(
  repository: StudyRepository,
  expected: UndoExpected,
  before: string | null | undefined,
  again: boolean,
): Promise<void> {
  if (again && before !== undefined) {
    const rows = await repository.cards([expected.deckId]);
    const now = rows.find((r) => cardKey(r) === cardKey(expected))?.updatedAt ?? null;
    if (now === before) return;
  }
  await repository.undo(expected);
}

async function refreshStamps(
  repository: StudyRepository,
  stamps: Map<string, string | null>,
  deckIds: string[],
) {
  const fresh = await repository.cards([...new Set(deckIds)]);
  for (const r of fresh) stamps.set(cardKey(r), r.updatedAt);
}
