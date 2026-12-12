// How far a written word is from another, and how far a spelling slip may go: what the writing mode forgives.

/**
 * The letters to add, take out, change or swap with the next one to turn `a` into `b` (Damerau's optimal string
 * alignment): «radail» is one from «radial».
 */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let before = new Array<number>(b.length + 1).fill(0);
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  let cur = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cur[j] = Math.min(cur[j]!, before[j - 2]! + 1);
      }
    }
    [before, prev, cur] = [prev, cur, before];
  }
  return prev[b.length]!;
}

/**
 * The slips a word of a name forgives: none up to three letters or in a number («c7», «viii» is not «vii»), one up to
 * seven, two from eight.
 */
export function tolerance(word: string): number {
  if (word.length <= 3 || /\d|^[ivx]+$/.test(word)) return 0;
  return word.length <= 7 ? 1 : 2;
}
