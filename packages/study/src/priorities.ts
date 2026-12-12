// Which priorities of each assessment the student studies, and a deck's figures counted only in them: a card or a row
// without a priority is of 1, and a figure the database or the content does not split counts as if all were chosen.

import type { ByPriority, Priority } from '@qv/schema/user';
import { ASSESSMENT_DEPTH, ancestorName } from './simple';
import type { StudyPlan } from './simple';

export const PRIORITIES: readonly Priority[] = [1, 2, 3];
export const DEFAULT_PRIORITIES: readonly Priority[] = [1, 2];

export type Chosen = ReadonlySet<Priority>;

interface NamedDeck {
  id: string;
  name: string;
  ownCards?: number | undefined;
  ownByPriority?: ByPriority | undefined;
}

export const priorityOf = (c: { priority?: number | null | undefined }): Priority =>
  c.priority === 2 || c.priority === 3 ? c.priority : 1;

/**
 * The student's choice; without one, 1 and 2, or all of them if the assessment has cards only of 3: nothing is saved,
 * so the day it gets cards of 1 or 2 the default is 1 and 2 again.
 */
export function prioritiesOf(
  plan: StudyPlan,
  assessmentDeckId: string,
  cards?: ByPriority,
): readonly Priority[] {
  return (
    plan.assessments.find((a) => a.deckId === assessmentDeckId)?.priorities ??
    defaultPriorities(cards)
  );
}

export const defaultPriorities = (cards?: ByPriority): readonly Priority[] =>
  cards && cards[0] + cards[1] === 0 && cards[2] > 0 ? PRIORITIES : DEFAULT_PRIORITIES;

/** Each deck's chosen priorities, those of its assessment (a deck above one has the default). */
export function chosenByDeck(decks: readonly NamedDeck[], plan: StudyPlan): Map<string, Chosen> {
  const idOf = new Map(decks.map((d) => [d.name, d.id]));
  const assessmentOf = (d: NamedDeck) =>
    idOf.get(ancestorName(d.name, ASSESSMENT_DEPTH) ?? '') ?? '';
  const cards = assessmentCards(decks, assessmentOf);
  const out = new Map<string, Chosen>();
  for (const d of decks) {
    const id = assessmentOf(d);
    out.set(d.id, new Set(prioritiesOf(plan, id, cards.get(id))));
  }
  return out;
}

/** Each assessment's cards by priority: a deck the content does not split is all of 1 (any, if it is not counted). */
export function assessmentCards(
  decks: readonly NamedDeck[],
  assessmentOf: (d: NamedDeck) => string,
): Map<string, ByPriority> {
  const cards = new Map<string, ByPriority>();
  for (const d of decks) {
    const id = assessmentOf(d);
    if (!id) continue;
    const by = d.ownByPriority ?? [d.ownCards ?? 1, 0, 0];
    const [a, b, c] = cards.get(id) ?? [0, 0, 0];
    cards.set(id, [a + by[0], b + by[1], c + by[2]]);
  }
  return cards;
}

/** The part of a figure by priority that is of the chosen priorities. */
export const chosenPart = (by: ByPriority, chosen: Chosen) =>
  PRIORITIES.reduce((t, p) => (chosen.has(p) ? t + by[p - 1]! : t), 0);

/** Of notes counted by the mask of their cards' priorities, those with a card of a chosen one. */
export function chosenNotes(byMask: readonly number[], chosen: Chosen): number {
  const mask = PRIORITIES.reduce((m, p) => (chosen.has(p) ? m | (1 << (p - 1)) : m), 0);
  return byMask.reduce((t, n, i) => ((i + 1) & mask ? t + n : t), 0);
}

interface NewFigures {
  own: number;
  ownBy?: ByPriority | undefined;
  /** Cards that are no longer new: seen. */
  seen: number;
  seenBy?: ByPriority | undefined;
  /** New cards that do not come: suspended (or buried, on the home page). */
  gone: number;
  goneBy?: ByPriority | undefined;
}

/**
 * The new cards left of the chosen priorities. Without the content's split everything is of 1; without the database's,
 * what was seen is taken as chosen (it can only have come out chosen, unless the choice changed).
 */
export function newLeftOf(f: NewFigures, chosen: Chosen): number {
  const { ownBy, seenBy, goneBy } = f;
  if (!ownBy) return chosen.has(1) ? Math.max(0, f.own - f.seen - f.gone) : 0;
  if (!seenBy || !goneBy) return Math.max(0, chosenPart(ownBy, chosen) - f.seen - f.gone);
  // An author may have taken cards out: what the user saw of them does not count against the others.
  return PRIORITIES.reduce(
    (t, p) =>
      chosen.has(p) ? t + Math.max(0, ownBy[p - 1]! - seenBy[p - 1]! - goneBy[p - 1]!) : t,
    0,
  );
}

interface PriorityRef {
  noteGuid: string;
  ord: number;
  priority?: number | null | undefined;
}

/** The rows whose priority is not their card's in the content, with the card's: what to copy to them. */
export function prioritiesToCopy(
  cards: readonly PriorityRef[],
  rows: readonly PriorityRef[],
): { noteGuid: string; ord: number; priority: Priority }[] {
  const of = new Map(cards.map((c) => [`${c.noteGuid}\u001f${c.ord}`, priorityOf(c)]));
  return rows.flatMap((r) => {
    const priority = of.get(`${r.noteGuid}\u001f${r.ord}`);
    return priority === undefined || priority === priorityOf(r)
      ? []
      : [{ noteGuid: r.noteGuid, ord: r.ord, priority }];
  });
}
