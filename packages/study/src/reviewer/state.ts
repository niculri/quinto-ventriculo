// The value of a study session (what the screen shows, what it can undo, the writes waiting) and its actions; read-only.
import type { DeckConfig, QueueState, QueueUpdate, Rating } from '@qv/srs';
import type { ActionName, AnswerToday, CardRef, StoredCard } from '@qv/schema/user';
import type { StudyData } from '../scheduler';
import type { HideAction, Shown } from '../session';
import type { Command, CommandId } from './commands';

/** What a toast says; the screen turns it into words (the package has no interface texts). */
export type ToastKind =
  | { readonly kind: 'leech' }
  | { readonly kind: 'leechSuspended' }
  | { readonly kind: 'hidden'; readonly action: HideAction }
  | { readonly kind: 'skipped' }
  | { readonly kind: 'neverAgain' }
  | { readonly kind: 'undone'; readonly action: ActionName }
  | { readonly kind: 'nothingToUndo' }
  | { readonly kind: 'redone'; readonly action: ActionName }
  | { readonly kind: 'nothingToRedo' }
  /** The database did not take back the last undo: another tab or device acted after it; what is saved stays. */
  | { readonly kind: 'undoRefused' }
  /** An answer was not saved: the card changed in another tab or device, and it leaves this session. */
  | { readonly kind: 'cardNotSaved' };

/** A toast has a number: `toastExpired` only takes away the one it names, not a newer one. */
export type Toast = ToastKind & { readonly id: number };

/** Why saving stopped. `message` is a text the repository wrote (it starts with «No se pudo»). */
export type SaveFailure =
  | { readonly kind: 'changedElsewhere' }
  | { readonly kind: 'message'; readonly message: string }
  | { readonly kind: 'notSaved' };

/** The rows a history item puts back: a card's key and its row before (undefined: it had none). */
export type RowsBefore = readonly (readonly [string, StoredCard | undefined])[];

/** What an answer or action changed, kept to put it back. `id` is the id of the command that saved it. */
export type HistoryItem =
  | {
      readonly kind: 'answer';
      readonly id: CommandId;
      readonly card: CardRef;
      readonly rating: Rating;
      readonly before: RowsBefore;
      readonly update: QueueUpdate;
      readonly queueToday: number;
      readonly answer: AnswerToday;
    }
  | {
      readonly kind: 'hide';
      readonly id: CommandId;
      readonly action: HideAction;
      readonly card: CardRef;
      readonly before: RowsBefore;
    }
  | {
      readonly kind: 'flag';
      readonly id: CommandId;
      readonly card: CardRef;
      readonly value: number;
      readonly before: RowsBefore;
    };

/** An undone step kept so «Rehacer» can replay it until another change clears the stack. */
export type RedoItem =
  | { readonly kind: 'answer'; readonly card: CardRef; readonly rating: Rating }
  | { readonly kind: 'hide'; readonly card: CardRef; readonly action: HideAction }
  | { readonly kind: 'flag'; readonly card: CardRef; readonly value: number };

export interface StudyState {
  readonly rootId: string;
  /** The deck's data as it is now (rows, answers of the day, cards still in it). */
  readonly data: Readonly<StudyData>;
  readonly configs: ReadonlyMap<string, DeckConfig>;
  readonly queue: QueueState;
  readonly shown: Shown | null;
  readonly revealed: boolean;
  /** Whether the session has looked for a card once: before that, an empty `shown` is not the end. */
  readonly started: boolean;
  /** The moment of the last card shown (the congratulations screen counts from it). */
  readonly now: number;
  readonly toast: Toast | null;
  readonly history: readonly HistoryItem[];
  readonly redoStack: readonly RedoItem[];
  readonly answeredInSession: number;
  readonly failure: SaveFailure | null;
  /** Every write and prefetch the session asked for, in order. */
  readonly outbox: readonly Command[];
  /** The action being reduced and how many commands it has asked for so far: what the next command's id is made of. */
  readonly turn: { readonly dispatch: number; readonly emitted: number };
  readonly nextToastId: number;
}

type StudyIntent =
  | { readonly type: 'opened'; readonly now: number }
  | { readonly type: 'showNext'; readonly now: number }
  | { readonly type: 'tick'; readonly now: number }
  | { readonly type: 'reveal' }
  | { readonly type: 'answer'; readonly rating: Rating; readonly now: number }
  | { readonly type: 'hide'; readonly action: HideAction; readonly now: number }
  | { readonly type: 'flag'; readonly value: number }
  | { readonly type: 'undo'; readonly now: number }
  | { readonly type: 'redo'; readonly now: number }
  | {
      readonly type: 'skipMissing';
      readonly card: Pick<CardRef, 'noteGuid' | 'ord'>;
      readonly now: number;
    }
  | { readonly type: 'toastExpired'; readonly id: number }
  | { readonly type: 'saveFailed'; readonly failure: SaveFailure }
  | { readonly type: 'saveResumed' }
  | { readonly type: 'cardChanged'; readonly card: CardRef; readonly now: number }
  | { readonly type: 'undoRefused' };

/**
 * An action as it is dispatched. `dispatch` numbers it, from outside the reducer: a replay of the action keeps the
 * number, so the commands it asks for keep their ids. Without it the reducer gives the next number after the last.
 */
export type StudyAction = StudyIntent & { readonly dispatch?: number };

/** Caps elapsed time on a card to the preset's maximum and clamps at 0 if the clock moves backwards. */
export const answerDurationMs = (now: number, shownAt: number, capSecs: number): number =>
  Math.max(0, Math.round(Math.min(now - shownAt, capSecs * 1000)));
