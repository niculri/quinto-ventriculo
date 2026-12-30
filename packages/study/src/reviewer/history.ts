// SPDX-License-Identifier: AGPL-3.0-or-later
// Portions derived from Anki (https://github.com/ankitects/anki), © Ankitects Pty Ltd and contributors,
// AGPL-3.0-or-later. Modified for El Quinto Ventrículo in 2026.

// The undo history of a session: the rows a step changes are kept before it, to put them back.
import type { ActionName, AnswerToday, CardRef, StoredCard } from '@qv/schema/user';
import { cardKey } from '../scheduler';
import type { HistoryItem, RedoItem, RowsBefore } from './state';

/** What an undone history item becomes on the redo stack. */
export function toRedoItem(item: HistoryItem): RedoItem {
  if (item.kind === 'answer') return { kind: 'answer', card: item.card, rating: item.rating };
  if (item.kind === 'hide') return { kind: 'hide', card: item.card, action: item.action };
  return { kind: 'flag', card: item.card, value: item.value };
}

/** The action name reported to the database and toasts for a history or redo item. */
export function actionOf(item: HistoryItem | RedoItem): ActionName {
  return item.kind === 'hide' ? item.action : item.kind;
}

/** Removes every item targeting `key` from a history or redo stack. */
export function dropCard<T extends { readonly card: CardRef }>(
  items: readonly T[],
  key: string,
): readonly T[] {
  return items.filter((item) => cardKey(item.card) !== key);
}

export function withoutLastAnswer(
  answers: readonly AnswerToday[],
  answer: AnswerToday,
): AnswerToday[] {
  const i = answers.lastIndexOf(answer);
  return i >= 0 ? answers.toSpliced(i, 1) : [...answers];
}

export function snapshotRows(
  rows: ReadonlyMap<string, StoredCard>,
  refs: readonly CardRef[],
): RowsBefore {
  const before = new Map<string, StoredCard | undefined>();
  for (const r of refs) before.set(cardKey(r), rows.get(cardKey(r)));
  return [...before];
}

export function restoreRows(
  rows: ReadonlyMap<string, StoredCard>,
  before: RowsBefore,
): Map<string, StoredCard> {
  const out = new Map(rows);
  for (const [k, row] of before) {
    if (row) out.set(k, row);
    else out.delete(k);
  }
  return out;
}

/** The rows with each of `changes` set (a row for a card, replacing its old one). */
export function withRows(
  rows: ReadonlyMap<string, StoredCard>,
  changes: readonly StoredCard[],
): Map<string, StoredCard> {
  const out = new Map(rows);
  for (const row of changes) out.set(cardKey(row), row);
  return out;
}
