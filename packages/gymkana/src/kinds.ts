// The kinds of structure an answer did not tell apart, as the station names write them: «arteria», «vena», «nervio».
import { ABBREVIATIONS, GENERIC } from './words';

const plain = (word: string) => word.normalize('NFD').replace(/[̀-ͯ]/g, '');
const key = (word: string) => plain(word).replace(/(os|as|o|a|es|e)$/, '');

/** The generic words that carry an accent, for a name that abbreviates them («M. romboides»). */
const ACCENTED = new Map([
  ['musculo', 'músculo'],
  ['musculos', 'músculos'],
  ['glandula', 'glándula'],
  ['tendon', 'tendón'],
  ['nucleo', 'núcleo'],
]);
const spelled = (word: string) => ACCENTED.get(word) ?? word;

const genericWords = (name: string) =>
  name
    .toLowerCase()
    .replace(
      /(?<!\p{L})(mm|aa|nn|vv|lig|gl|art|m|a|n|v|r)\.\s*/gu,
      (_, x: string) => `${spelled(ABBREVIATIONS.get(x)!)} `,
    )
    .split(/[^\p{L}]+/u)
    .filter((w) => GENERIC.has(plain(w)));

const has = (words: readonly string[], word: string) => words.some((w) => key(w) === key(word));
const unique = (words: readonly string[]) => words.filter((w, i) => !has(words.slice(0, i), w));

/**
 * The station's kind first: the words it needed (`needed`, without accents: «arteria», «arteria y vena», «tendón» next
 * to «Músculo X»). Then each rival's: its words the station lacks, else its first one the station's kind does not say
 * («músculo» next to «Tendón del músculo X»; none for «Venas X» next to «Arteria y vena X»).
 */
export function kindsOf(
  name: string,
  needed: readonly string[],
  rivals: readonly string[],
): string[] {
  const words = genericWords(name);
  const own = needed.map((n) => words.find((w) => plain(w) === n) ?? spelled(n));
  const kinds = [own];
  for (const rival of rivals.map(genericWords)) {
    const apart = unique(rival.filter((w) => !has(words, w)));
    kinds.push(apart.length ? apart : rival.filter((w) => !has(own, w)).slice(0, 1));
  }
  const said = new Map<string, string>();
  for (const k of kinds) {
    const id = k.map(key).join(' ');
    if (id && !said.has(id)) said.set(id, k.join(' y '));
  }
  return [...said.values()];
}
