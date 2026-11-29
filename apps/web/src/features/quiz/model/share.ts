// How a share of first attempts is told: under 10 only how many, from 10 «x de n», from 20 with Wilson's 95 % range
// (a few answers say little, and a share without its range says more than it knows).
import type { Tally } from './tallies';

const MIN_COUNT = 10;
const MIN_RANGE = 20;

const Z = 1.96;

export type Share =
  | { kind: 'few'; answered: number }
  | { kind: 'count'; right: number; answered: number }
  | { kind: 'range'; right: number; answered: number; low: number; high: number };

/** Wilson's 95 % interval of `right` of `n`, in whole percents. */
export function wilson(right: number, n: number) {
  const p = right / n;
  const center = p + (Z * Z) / (2 * n);
  const half = Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n));
  const d = 1 + (Z * Z) / n;
  return {
    low: Math.round(Math.max(0, (center - half) / d) * 100),
    high: Math.round(Math.min(1, (center + half) / d) * 100),
  };
}

export function shareOf(t: Tally): Share {
  if (t.answered < MIN_COUNT) return { kind: 'few', answered: t.answered };
  if (t.answered < MIN_RANGE) return { kind: 'count', right: t.right, answered: t.answered };
  return { kind: 'range', right: t.right, answered: t.answered, ...wilson(t.right, t.answered) };
}
