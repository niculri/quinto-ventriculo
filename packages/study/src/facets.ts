// A gymkana's regions and sources as studying counts them: which ones a card or a figure is of, and a figure by
// priority less what is of those not chosen (a card without a region or a source is of every one).

import type { ByPriority } from '@qv/schema/user';

/** Null: every one, also in an assessment without any. */
export interface FacetChoice {
  regions: ReadonlySet<string> | null;
  sources: ReadonlySet<string> | null;
}

export interface FacetKey {
  region?: string | null | undefined;
  source?: string | null | undefined;
}

/** A figure by priority of the cards or rows of one region and source. */
export interface FacetFigure extends FacetKey {
  by: ByPriority;
}

const passes = (chosen: ReadonlySet<string> | null, value: string | null | undefined) =>
  value === null || value === undefined || chosen === null || chosen.has(value);

export const facetChosen = (choice: FacetChoice, key: FacetKey) =>
  passes(choice.regions, key.region) && passes(choice.sources, key.source);

export const restricts = (choice: FacetChoice) =>
  choice.regions !== null || choice.sources !== null;

/** The figure less its part of the regions and sources not chosen. */
export function chosenFacets(
  by: ByPriority,
  facets: readonly FacetFigure[] | undefined,
  choice: FacetChoice,
): ByPriority {
  if (!facets || !restricts(choice)) return by;
  const out: ByPriority = [...by];
  for (const f of facets) {
    if (facetChosen(choice, f)) continue;
    for (const i of [0, 1, 2] as const) out[i] -= f.by[i];
  }
  return out;
}

/**
 * Each saved region or source that is still one of the assessment's; none (every one) when nothing was saved, when
 * none of them is there any more, or when the assessment has none.
 */
export function chosenOf(saved: readonly string[] | undefined, existing: ReadonlySet<string>) {
  if (!saved) return null;
  const kept = saved.filter((x) => existing.has(x));
  return kept.length ? new Set(kept) : null;
}

/** Adds the figures of the same region and source. */
export function addFacets(
  into: Map<string, FacetFigure>,
  facets: readonly FacetFigure[] | undefined,
  sign: 1 | -1 = 1,
) {
  for (const f of facets ?? []) {
    const key = JSON.stringify([f.region ?? null, f.source ?? null]);
    const now = into.get(key)?.by ?? [0, 0, 0];
    into.set(key, {
      region: f.region ?? null,
      source: f.source ?? null,
      by: [now[0] + sign * f.by[0], now[1] + sign * f.by[1], now[2] + sign * f.by[2]],
    });
  }
  return into;
}
