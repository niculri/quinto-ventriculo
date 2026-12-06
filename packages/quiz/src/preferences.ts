// The cover's choices of a test section (groups, weeks, how many questions, which ones and of which kind, the time
// for each and the mixes), restored from what was saved: what is not known goes back to its default.

/** Questions in a round; 0: all the chosen ones. */
export const COUNT_CHOICES = [10, 20, 50, 0] as const;
/** Seconds for each question; 0: no time limit. */
export const SECONDS_CHOICES = [0, 60, 90] as const;
/** Which of the chosen questions: all, the never answered, the ever wrong, or the wrong the last time. */
export const ONLY_CHOICES = ['all', 'unseen', 'wrong', 'wrongLast'] as const;
export type Only = (typeof ONLY_CHOICES)[number];
/** Which kind of question, in a section with both: all, the ones with alternatives, or the essays. */
export const KIND_CHOICES = ['all', 'choice', 'essay'] as const;
export type KindChoice = (typeof KIND_CHOICES)[number];

export interface Preferences {
  groups: string[];
  /** The weeks chosen, when the section's questions have one. */
  units: string[];
  count: number;
  only: Only;
  kind: KindChoice;
  seconds: number;
  shuffle: boolean;
  shuffleOptions: boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function choice<T>(raw: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((a) => a === raw) ?? fallback;
}

/** The saved ones that still exist, in the section's order; none left (or none saved) means all of them. */
function known(raw: unknown, ids: readonly string[]): string[] {
  const saved = Array.isArray(raw) ? raw.filter((g) => typeof g === 'string') : null;
  const kept = saved ? ids.filter((id) => saved.includes(id)) : [];
  return kept.length ? kept : ids.slice();
}

export function restorePreferences(
  raw: unknown,
  groupIds: readonly string[],
  unitIds: readonly string[] = [],
): Preferences {
  const p = isRecord(raw) ? raw : {};
  return {
    groups: known(p.groups, groupIds),
    units: known(p.units, unitIds),
    count: choice(p.count, COUNT_CHOICES, 0),
    only: choice(p.only, ONLY_CHOICES, 'all'),
    kind: choice(p.kind, KIND_CHOICES, 'all'),
    seconds: choice(p.seconds, SECONDS_CHOICES, 0),
    shuffle: p.shuffle === true,
    shuffleOptions: p.shuffleOptions === true,
  };
}
