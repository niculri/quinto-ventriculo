// Which priorities (and gymkana regions and sources) of each assessment the student studies, and a deck's figures
// counted only in them; what has no priority is of 1, and what is not split counts as if all were chosen.

import type { ByPriority, Priority } from '@qv/schema/user';
import { chosenFacets, chosenOf, facetChosen } from './facets';
import type { FacetChoice, FacetFigure, FacetKey } from './facets';
import { ASSESSMENT_DEPTH, ancestorName } from './simple';
import type { StudyPlan } from './simple';

export const PRIORITIES: readonly Priority[] = [1, 2, 3];
export const DEFAULT_PRIORITIES: readonly Priority[] = [1, 2];

/** What gives new cards: a card is of it when its priority, its region and its source are chosen. */
export interface Chosen extends FacetChoice {
  priorities: ReadonlySet<Priority>;
}

interface NamedDeck {
  id: string;
  name: string;
  ownCards?: number | undefined;
  ownByPriority?: ByPriority | undefined;
  ownFacets?: readonly FacetFigure[] | undefined;
}

export const priorityOf = (c: { priority?: number | null | undefined }): Priority =>
  c.priority === 2 || c.priority === 3 ? c.priority : 1;

type ChosenCard = FacetKey & { priority?: number | null | undefined };

export const isChosen = (chosen: Chosen, c: ChosenCard) =>
  chosen.priorities.has(priorityOf(c)) && facetChosen(chosen, c);

/** A new card the student left out: of a priority, a region or a source not chosen (never in a deck not counted). */
export const leftOut = (chosen: Chosen | undefined, c: ChosenCard) =>
  chosen !== undefined && !isChosen(chosen, c);

/** What leaves a card out: its priority, its region or its source not chosen (one or more of them). */
export interface LeftOutBy {
  priorities: boolean;
  regions: boolean;
  sources: boolean;
}

export const leftOutBy = (chosen: Chosen, c: ChosenCard): LeftOutBy => ({
  priorities: !chosen.priorities.has(priorityOf(c)),
  regions: !facetChosen(chosen, { region: c.region }),
  sources: !facetChosen(chosen, { source: c.source }),
});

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

/** The regions and sources the assessment's cards have: a saved one that is not among them is not taken. */
function existingFacets(decks: readonly NamedDeck[]) {
  const regions = new Set<string>();
  const sources = new Set<string>();
  for (const f of decks.flatMap((d) => d.ownFacets ?? [])) {
    if (f.region) regions.add(f.region);
    if (f.source) sources.add(f.source);
  }
  return { regions, sources };
}

/** What an assessment's decks give new cards of, by the student's choice. */
export function choiceOf(
  plan: StudyPlan,
  assessmentDeckId: string,
  decks: readonly NamedDeck[],
): Chosen {
  const cards = assessmentCards(decks, () => assessmentDeckId).get(assessmentDeckId);
  const setting = plan.assessments.find((a) => a.deckId === assessmentDeckId);
  const existing = existingFacets(decks);
  return {
    priorities: new Set(prioritiesOf(plan, assessmentDeckId, cards)),
    regions: chosenOf(setting?.regions, existing.regions),
    sources: chosenOf(setting?.sources, existing.sources),
  };
}

/** Each deck's choice, that of its assessment (a deck above one has the default). */
export function chosenByDeck(decks: readonly NamedDeck[], plan: StudyPlan): Map<string, Chosen> {
  const idOf = new Map(decks.map((d) => [d.name, d.id]));
  const assessmentOf = (d: NamedDeck) =>
    idOf.get(ancestorName(d.name, ASSESSMENT_DEPTH) ?? '') ?? '';
  const groups = new Map<string, NamedDeck[]>();
  for (const d of decks) {
    const id = assessmentOf(d);
    groups.set(id, [...(groups.get(id) ?? []), d]);
  }
  const out = new Map<string, Chosen>();
  for (const [id, group] of groups) {
    const chosen = choiceOf(plan, id, group);
    for (const d of group) out.set(d.id, chosen);
  }
  return out;
}

/** Each assessment's cards by priority: a deck the content does not split is all of 1 (any, if it is not counted). */
function assessmentCards(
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
  PRIORITIES.reduce((t, p) => (chosen.priorities.has(p) ? t + by[p - 1]! : t), 0);

/** Of notes counted by the mask of their cards' priorities, those with a card of a chosen one. */
export function chosenNotes(byMask: readonly number[], chosen: Chosen): number {
  const mask = PRIORITIES.reduce((m, p) => (chosen.priorities.has(p) ? m | (1 << (p - 1)) : m), 0);
  return byMask.reduce((t, n, i) => ((i + 1) & mask ? t + n : t), 0);
}

/** chosenNotes() less the notes of the regions and sources not chosen. */
export function chosenNotesIn(
  byMask: readonly number[],
  facets: readonly (FacetKey & { byMask: readonly number[] })[] | undefined,
  chosen: Chosen,
): number {
  const off = (facets ?? []).filter((f) => !facetChosen(chosen, f));
  return off.reduce((t, f) => t - chosenNotes(f.byMask, chosen), chosenNotes(byMask, chosen));
}

interface NewFigures {
  own: number;
  ownBy?: ByPriority | undefined;
  ownFacets?: readonly FacetFigure[] | undefined;
  /** Cards that are no longer new: seen. */
  seen: number;
  seenBy?: ByPriority | undefined;
  seenFacets?: readonly FacetFigure[] | undefined;
  /** New cards that do not come: suspended (or buried, on the home page). */
  gone: number;
  goneBy?: ByPriority | undefined;
  goneFacets?: readonly FacetFigure[] | undefined;
}

/**
 * The new cards left of what is chosen. Without the content's split everything is of 1 and of every region; without the
 * database's, what was seen is taken as chosen (it can only have come out chosen, unless the choice changed).
 */
export function newLeftOf(f: NewFigures, chosen: Chosen): number {
  const ownBy = f.ownBy && chosenFacets(f.ownBy, f.ownFacets, chosen);
  const seenBy = f.seenBy && chosenFacets(f.seenBy, f.seenFacets, chosen);
  const goneBy = f.goneBy && chosenFacets(f.goneBy, f.goneFacets, chosen);
  if (!ownBy) return chosen.priorities.has(1) ? Math.max(0, f.own - f.seen - f.gone) : 0;
  if (!seenBy || !goneBy) return Math.max(0, chosenPart(ownBy, chosen) - f.seen - f.gone);
  // An author may have taken cards out: what the user saw of them does not count against the others.
  return PRIORITIES.reduce(
    (t, p) =>
      chosen.priorities.has(p)
        ? t + Math.max(0, ownBy[p - 1]! - seenBy[p - 1]! - goneBy[p - 1]!)
        : t,
    0,
  );
}

interface CardRef extends FacetKey {
  noteGuid: string;
  ord: number;
  priority?: number | null | undefined;
}

export interface CardToCopy {
  noteGuid: string;
  ord: number;
  priority: Priority;
  region: string | null;
  source: string | null;
}

/** The rows whose priority, region or source is not their card's in the content, with the card's: what to copy. */
export function prioritiesToCopy(
  cards: readonly CardRef[],
  rows: readonly CardRef[],
): CardToCopy[] {
  const of = new Map(cards.map((c) => [`${c.noteGuid}\u001f${c.ord}`, c]));
  return rows.flatMap((r) => {
    const c = of.get(`${r.noteGuid}\u001f${r.ord}`);
    if (!c) return [];
    const card = {
      noteGuid: r.noteGuid,
      ord: r.ord,
      priority: priorityOf(c),
      region: c.region ?? null,
      source: c.source ?? null,
    };
    const same =
      card.priority === priorityOf(r) &&
      card.region === (r.region ?? null) &&
      card.source === (r.source ?? null);
    return same ? [] : [card];
  });
}
