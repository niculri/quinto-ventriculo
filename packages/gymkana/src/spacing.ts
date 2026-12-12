// Other readings of an answer: a space or a hyphen too many or too few («esterno cleidomastoideo», «arteriaaxilar»)
// and little words written fast («tendón dle músculo», «cuello dela escápula»).
import { editDistance, tolerance } from './distance';
import { GENERIC, LITTLE_WORDS } from './words';

type Vocabularies = readonly ReadonlySet<string>[];

const remembered = new WeakMap<ReadonlySet<string>, Map<string, boolean>>();

/** Whether `w` is a word of the names, or one with a slip of it (at most `most` letters). */
const nearWord = (w: string, vocabularies: Vocabularies, most = 2) =>
  vocabularies.some((vocabulary) => nearIn(w, vocabulary, most));

function nearIn(w: string, vocabulary: ReadonlySet<string>, most: number): boolean {
  let seen = remembered.get(vocabulary);
  if (!seen) remembered.set(vocabulary, (seen = new Map<string, boolean>()));
  const asked = `${most}:${w}`;
  let near = seen.get(asked);
  if (near === undefined) {
    near = [...vocabulary].some((v) => {
      const slips = Math.min(tolerance(v), most);
      return Math.abs(v.length - w.length) <= slips && editDistance(w, v) <= slips;
    });
    seen.set(asked, near);
  }
  return near;
}

const known = (w: string, vocabularies: Vocabularies) => vocabularies.some((v) => v.has(w));

/** A word cut in two at `at` where one side is a word of the names and the other one is (or nearly). */
function splitsAt(w: string, at: number, vocabularies: Vocabularies): boolean {
  const [head, tail] = [w.slice(0, at), w.slice(at)];
  return (
    (known(head, vocabularies) && nearWord(tail, vocabularies)) ||
    (known(tail, vocabularies) && nearWord(head, vocabularies))
  );
}

/**
 * The answer with two or three written words of three letters or more joined into a word of the names (one slip at
 * most: «no ciliadas» is not «ciliadas»), and with a word that is none of them cut into two that are. Each reading is
 * checked as any other answer, so no rule is skipped.
 */
export function spacings(words: readonly string[], vocabularies: Vocabularies): string[][] {
  const out: string[][] = [];
  const replaced = (i: number, n: number, by: readonly string[]) => [
    ...words.slice(0, i),
    ...by,
    ...words.slice(i + n),
  ];
  words.forEach((w, i) => {
    for (let n = 2; n <= 3 && i + n <= words.length; n++) {
      const pieces = words.slice(i, i + n);
      const joined = pieces.join('');
      if (pieces.every((p) => p.length >= 3) && nearWord(joined, vocabularies, 1)) {
        out.push(replaced(i, n, [joined]));
      }
    }
    const cuts = w.length < 6 || nearWord(w, vocabularies) ? 0 : w.length - 5;
    for (let at = 3; at < 3 + cuts; at++) {
      if (splitsAt(w, at, vocabularies)) out.push(replaced(i, 1, [w.slice(0, at), w.slice(at)]));
    }
  });
  return out;
}

/** A little word with a slip: «dle», «dee», «ls»; never a number («xi»). */
const littleSlip = (w: string) =>
  w.length >= 2 &&
  w.length <= 4 &&
  !/\d|^[ivx]+$/.test(w) &&
  LITTLE_WORDS.some((l) => editDistance(w, l) === 1);

/** `w` without the little words glued to its ends, if what is left is a word of the names or nothing («dela»). */
function unglued(w: string, vocabularies: Vocabularies, glued = false): string | undefined {
  if (glued && (!w || known(w, vocabularies))) return w;
  for (const l of LITTLE_WORDS) {
    const rest =
      (w.startsWith(l) ? unglued(w.slice(l.length), vocabularies, true) : undefined) ??
      (w.endsWith(l) ? unglued(w.slice(0, -l.length), vocabularies, true) : undefined);
    if (rest !== undefined) return rest;
  }
  return undefined;
}

/**
 * Whether `w` may be a word of the names or a generic one with a slip: «ven» (vena), and «nl» (no) for a word of two
 * letters, that changes the answer. «ed» stays «de»: «red» has three letters and takes no slip.
 */
const slipOfAWord = (w: string, vocabularies: Vocabularies) =>
  nearWord(w, [...vocabularies, GENERIC]) ||
  vocabularies.some((words) => [...words].some((v) => v.length <= 2 && editDistance(w, v) === 1));

/**
 * What is left of `w` without its little words: nothing for one with a slip or only little words between two other
 * words («dle», «delos»), unless it may as well be a slip of another word («nl», «ven»); a word of the names glued to
 * them («tendondel»). None: `w` stays.
 */
function tidied(w: string, inside: boolean, vocabularies: Vocabularies): string | undefined {
  if (known(w, vocabularies)) return undefined;
  const rest = unglued(w, vocabularies);
  const slip = littleSlip(w) && !slipOfAWord(w, vocabularies);
  if (inside && (slip || rest === '')) return '';
  return rest && !nearWord(w, vocabularies) ? rest : undefined;
}

/**
 * The answer without the little words written fast, if it had any: one with a slip («tendón dle músculo») or glued to
 * a word («cuerpodela clavícula», «tendondel músculo»). A word of the names stays («ala»).
 */
export function withoutLittleWords(
  words: readonly string[],
  vocabularies: Vocabularies,
): string[] | undefined {
  const rests = words.map((w, i) => tidied(w, i > 0 && i < words.length - 1, vocabularies));
  if (rests.every((rest) => rest === undefined)) return undefined;
  return words.flatMap((w, i) => {
    const rest = rests[i];
    if (rest === undefined) return [w];
    return rest ? [rest] : [];
  });
}
