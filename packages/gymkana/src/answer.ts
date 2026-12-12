// SPDX-License-Identifier: AGPL-3.0-or-later
// Ported from El Rincón de la Gymkana (its app.js: normalizar, palabraOK, compararPalabras, alternativas, lev and
// corregir), by this project's author.
/**
 * Checks a written name against a station's: no accents, «m.», another order, synonyms and small mistakes pass; a
 * word that names another structure (interna for externa, maxilar for axilar) or another station's name never does.
 */
import { anotherAnatomyWord } from './anatomy';
import { editDistance, tolerance } from './distance';
import { kindsOf } from './kinds';
import { spacings, withoutLittleWords } from './spacing';
import { ABBREVIATIONS, GENERIC, KEY_WORDS, SHORT_FORMS, STOP_WORDS } from './words';

/** From this score up, the answer counts as right. */
export const CORRECT_SCORE = 0.9;

export const isCorrect = (score: number) => score >= CORRECT_SCORE;

/** A word of a name and the part of it it belongs to: «Proceso temporal | del hueso cigomático». */
interface Token {
  word: string;
  part: number;
}

const CONNECTORS = new Set(['de', 'del']);

/** The words of the gymkana's names, and whether the answer is a single word. */
interface Context {
  vocabulary: ReadonlySet<string>;
  alone: boolean;
}

/** How well a name matches: see `grade`. */
interface Grade {
  score: number;
  omitted: number;
  cost: number;
  /** The name's words that matched, and the generic ones among them left out. */
  alt: readonly Token[];
  dropped: readonly Token[];
}

/**
 * A written answer's score and, when it was wrong only for not saying what it is, the kinds it could be: the
 * station's first («arteria», «vena», «nervio»).
 */
export interface Judgement {
  score: number;
  kinds: string[];
}

const NONE = { score: 0, cost: 0 };
const INEXACT = 0.5;

const stem = (w: string) => w.replace(/(os|as|o|a|es|e)$/, '');
const isKey = (w: string) => KEY_WORDS.has(w) || KEY_WORDS.has(stem(w));
const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function tokens(text: string): Token[] {
  const words = plain(text)
    .replace(
      /\b(mm|aa|nn|vv|lig|gl|art|m|a|n|v|r)\.\s*/g,
      (_, x: string) => `${ABBREVIATIONS.get(x)!} `,
    )
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .flatMap((w) => SHORT_FORMS.get(w)?.split(' ') ?? [w]);
  // «m recto lateral», «n facial»: an abbreviation without its dot at the start; not «a» («a nivel renal»).
  const first = ABBREVIATIONS.get(words[0] ?? '');
  if (words.length > 1 && first && words[0] !== 'a') words[0] = first;
  const out: Token[] = [];
  let part = 0;
  for (const word of words) {
    if (CONNECTORS.has(word)) part++;
    else if (!STOP_WORDS.has(word)) out.push({ word, part });
  }
  return out;
}

/** The words of a name: lower case, without accents, abbreviations spelled out and without «de», «la»… */
export function normalize(text: string): string[] {
  return tokens(text).map((t) => t.word);
}

/**
 * How far `x` is from `y`: 0, the same word; a half, the same but for gender or number; from 1, the letters a small
 * spelling mistake changes; none (infinite), another word.
 */
function wordCost(x: string, y: string, context: Context): number {
  if (x === y) return 0;
  if (stem(x) === stem(y) || zPlural(x, y) || zPlural(y, x)) return INEXACT;
  if (isKey(x) && isKey(y)) return Infinity;
  const distance = editDistance(x, y);
  return distance <= tolerance(y) && !nearerWord(x, y, distance, context) ? distance : Infinity;
}

/** «raíces» is «raíz» in plural. */
const zPlural = (plural: string, one: string) =>
  one.endsWith('z') && plural === `${one.slice(0, -1)}ces`;

/**
 * Whether `x` is (or is nearer) another word of the gymkana's names than `y`, or is another anatomical word: then it
 * names that one, it is no slip («aductor» for «abductor», «maxilar» for «axilar»). Among other words, one of the same
 * root as `y` is a slip («vaina carótida» for «vaina carotídea»), but alone it names something else («tibial» is not
 * «tibia»). Just as near is no slip either when the two words tell structures apart («abuctor»: abductor or aductor)
 * or, alone, when `y` has four letters and the other is a longer word of its root («ulnr»: ulna or ulnar).
 */
function nearerWord(x: string, y: string, distance: number, context: Context): boolean {
  if (anotherAnatomyWord(x, y) && (context.alone || !sameRoot(x, y))) return true;
  const key = isKey(y);
  for (const v of context.vocabulary) {
    if (stem(v) === stem(y) || (!context.alone && sameRoot(v, y))) continue;
    if (stem(v) === stem(x)) return true;
    const either =
      (key && isKey(v)) ||
      (context.alone && y.length <= 4 && v.length > y.length && sameRoot(v, y));
    const most = either ? distance : distance - 1;
    if (Math.abs(v.length - x.length) <= most && editDistance(x, v) <= most) return true;
  }
  return false;
}

const sameRoot = (a: string, b: string) => {
  const [x, y] = [stem(a), stem(b)];
  return x.startsWith(y) || y.startsWith(x);
};

/** Each part of the name together, in any order: «hueso cigomático proceso temporal», not «proceso cigomático hueso temporal». */
function partsTogether(parts: readonly number[]): boolean {
  const seen = new Set<number>();
  return parts.every((p, i) => {
    if (i > 0 && parts[i - 1] === p) return true;
    if (seen.has(p)) return false;
    seen.add(p);
    return true;
  });
}

/**
 * The first free word that is `w` but for gender or number, else the nearest, and how far (as `wordCost`); none: -1.
 * Not the exact one further on: in «Nervios digitales del nervio radial», «nervio digital del nervio radial» would
 * take the second part's «nervio» first and break the parts.
 */
function bestMatch(
  w: string,
  free: readonly Token[],
  context: Context,
): { at: number; cost: number } {
  let at = -1;
  let cost = Infinity;
  for (let j = 0; j < free.length && cost > INEXACT; j++) {
    const c = wordCost(w, free[j]!.word, context);
    if (c < cost) {
      cost = c;
      at = j;
    }
  }
  return { at, cost };
}

/**
 * 1: the same words in any order (each part of the name together); 0.95: with a small spelling mistake; 0: something
 * else. And how far, all the words together (as `wordCost`).
 */
function compareWords(
  written: readonly string[],
  expected: readonly Token[],
  context: Context,
): { score: number; cost: number } {
  if (written.length !== expected.length) return NONE;
  const free = [...expected];
  const parts: number[] = [];
  let score = 1;
  let cost = 0;
  for (const w of written) {
    const match = bestMatch(w, free, context);
    if (match.at < 0) return NONE;
    if (match.cost >= 1) score = 0.95;
    cost += match.cost;
    parts.push(free[match.at]!.part);
    free.splice(match.at, 1);
  }
  return partsTogether(parts) ? { score, cost } : NONE;
}

/** After a comma, what does not change the structure: how it was dissected, a view, the spinal nerve's number. */
const DROPPABLE = [
  /^(?:(?:seccionad|reclinad|cortad|rebatid|abiert|desplazad)[a-z]*(?: hacia [a-z]+)?(?: y |$))+$/,
  /^(?:en desarrollo|borde cortado|superficie de corte|vista desde .+|c[1-8])$/,
];
/** After a comma, its origin or what goes with it («del etmoides», «con los nervios…»), up to the end. */
const DESCRIPTION = /^(?:con|del?) /;
/** A cranial nerve's number after its name («Nervio óptico, NC II»): it names the nerve by itself. */
const NERVE_NUMBER = /^nc (?:[ivx]+|v[1-3])$/;

/** «Nervio óptico, NC II, porción intracraneal» → «Nervio óptico, porción intracraneal» and «NC II, porción intracraneal». */
function withoutQualifiers(part: string): string[] {
  const tails = part.split(',');
  const head = tails.shift()!;
  const kept: string[] = [];
  const names = [head];
  for (const tail of tails) {
    const t = plain(tail).trim().replace(/\s+/g, ' ');
    if (DESCRIPTION.test(t)) break;
    if (NERVE_NUMBER.test(t)) names.push(tail);
    else if (!DROPPABLE.some((r) => r.test(t))) kept.push(tail);
  }
  if (kept.length === tails.length) return [];
  return names.map((n) => [n, ...kept].join(','));
}

function alternativeTokens(name: string): Token[][] {
  const out: string[] = [];
  const outside = name.replace(/\([^)]*\)/g, ' ');
  for (const part of outside.split(/\s\/\s|;|:/)) {
    out.push(part, ...withoutQualifiers(part));
    const either = /^(.*\s)?(\S+)\so\s(\S+)\s*$/.exec(part);
    if (either) out.push((either[1] ?? '') + either[2]!, (either[1] ?? '') + either[3]!);
    const sides = part.split(/\so\s/);
    if (sides.length === 2 && sides[1]!.trim().split(/\s+/).length > 1) out.push(...sides);
  }
  for (const m of name.matchAll(/\(([^)]*)\)/g)) {
    out.push(...m[1]!.split(/,|\so\s/).filter((s) => /\s/.test(s.trim()) || s.trim().length > 4));
  }
  return out.map(tokens).filter((a) => a.length);
}

/**
 * The names a station accepts: each one between «/», «;» or «:», each side of an «o» («Mesodermo somítico o
 * paraxial»), without what a comma adds about the dissection («Vena yugular interna, reclinada»), and the synonyms in
 * parentheses, but not a figure's letters («Notocorda (N)»): one word of up to four letters is not an answer anyone
 * writes.
 */
export function alternatives(name: string): string[][] {
  return alternativeTokens(name).map((a) => a.map((t) => t.word));
}

const allNames = (name: string) => [tokens(name), ...alternativeTokens(name)];

/**
 * How well the words name a station: its score, how many of «músculo», «arteria»… were left out and how far its
 * words are from the ones written. The generic words may be left out, but the ones written have to be in the name:
 * «ramo marginal mandibular del facial» is the nerve's branch, «arteria facial» is not the nerve.
 */
function grade(words: readonly string[], name: string, context: Context): Grade {
  const written = new Set(words.map(stem));
  let best: Grade = { ...NONE, omitted: 0, alt: [], dropped: [] };
  for (const alt of allNames(name)) {
    const shorter = alt.filter((t) => !GENERIC.has(t.word) || written.has(stem(t.word)));
    const tries = shorter.length < alt.length ? [alt, shorter] : [alt];
    for (const tried of tries) {
      const dropped = alt.filter((t) => !tried.includes(t));
      const g = { ...compareWords(words, tried, context), omitted: dropped.length, alt, dropped };
      if (g.score && compare(g, best) > 0) best = g;
    }
  }
  return best;
}

/** Which grade names its station better: a higher score, then fewer generic words left out, then nearer words. */
const compare = (a: Grade, b: Grade) =>
  a.score - b.score || b.omitted - a.omitted || b.cost - a.cost;

const structureKeys = (name: string) =>
  new Set(
    allNames(name).map((alt) =>
      alt
        .map((t) => stem(t.word))
        .sort()
        .join(' '),
    ),
  );

/** Two stations of one structure: a name of one is a name of the other («Vena subclavia» and «…, seccionada»). */
function sameStructure(a: string, b: string): boolean {
  const keys = structureKeys(a);
  return [...structureKeys(b)].some((k) => keys.has(k));
}

const vocabularies = new WeakMap<readonly string[], ReadonlySet<string>>();

/** The words a name can be written with: not a figure's letters («Seno medular (MS)»), that are no answer. */
const wordsOf = (name: string) => alternativeTokens(name).flatMap((alt) => alt.map((t) => t.word));

function vocabularyOf(names: readonly string[]): ReadonlySet<string> {
  let vocabulary = vocabularies.get(names);
  if (!vocabulary) {
    vocabulary = new Set(names.flatMap(wordsOf));
    vocabularies.set(names, vocabulary);
  }
  return vocabulary;
}

/**
 * How well a written answer names the station, from 0 to 1. The whole name as written on the card, parentheses
 * included, counts too. An answer that names one of `others` (the gymkana's other stations) as well or better is
 * wrong: «subclavia» is the artery or the vein, not the muscle «subclavio», nor «facial» the artery when the vein is a
 * station too («arteria facial» is). And a word of their names is no slip for another word: «tibial» is not «tibia»,
 * nor «esternohioideo» «esternotiroideo».
 */
export const checkAnswer = (written: string, name: string, others: readonly string[] = []) =>
  judgeAnswer(written, name, others).score;

/** `checkAnswer`, and the kinds of structure the answer did not tell apart (see `Judgement`). */
export function judgeAnswer(
  written: string,
  name: string,
  others: readonly string[] = [],
): Judgement {
  const words = normalize(written);
  if (!words.length) return { score: 0, kinds: [] };
  const vocabulary = vocabularyOf(others);
  // A leading «a» without its dot may be «arteria» («a maxilar») or not («a nivel renal»): the reading that fits best.
  const asArtery = /^\s*a\s/i.test(written) ? [['arteria', ...words]] : [];
  const wordSets = [vocabulary, new Set(wordsOf(name))];
  const tidy = withoutLittleWords(words, wordSets);
  const readings = [
    words,
    ...spacings(words, wordSets),
    ...(tidy ? [tidy, ...spacings(tidy, wordSets)] : []),
    ...asArtery,
  ];
  const judged = readings.map((r) => judge(r, name, others, { vocabulary, alone: r.length === 1 }));
  const score = Math.max(...judged.map((j) => j.score));
  // Read as «arteria», the «a» may name another station («a axilar» at the vein): then it is that one.
  const another = asArtery.some((r) => namesAnother(r, name, others, { vocabulary, alone: false }));
  const kinds =
    isCorrect(score) || another ? [] : (judged.find((j) => j.kinds.length)?.kinds ?? []);
  return { score, kinds };
}

const namesAnother = (
  words: readonly string[],
  name: string,
  others: readonly string[],
  context: Context,
) =>
  others.some(
    (o) => o !== name && !sameStructure(name, o) && isCorrect(grade(words, o, context).score),
  );

/** Every word of the name written, one of them its kind: «Músculo X» named, not «X». */
const namedWhole = (g: Grade) => g.omitted === 0 && g.alt.some((t) => GENERIC.has(t.word));

function judge(
  words: readonly string[],
  name: string,
  others: readonly string[],
  context: Context,
): Judgement {
  const mine = grade(words, name, context);
  if (mine.score < CORRECT_SCORE) return { score: mine.score, kinds: [] };
  const rivals = rivalsOf(words, name, others, context, mine);
  if (!rivals.length) return { score: mine.score, kinds: [] };
  // An answer nearer another station's words names that one («subclavia» is the artery, not the muscle «subclavio»),
  // and so does one with all of them, its kind too («músculo X» next to «Tendón del músculo X»); one that matches
  // them just as well only lacked what it is, if saying it is enough.
  const tie =
    mine.omitted > 0 &&
    rivals.every(
      (r) => r.grade.score === mine.score && r.grade.cost >= mine.cost && !namedWhole(r.grade),
    );
  if (!tie) return { score: 0, kinds: [] };
  const needed = neededWords(mine, name, others, context);
  const kinds = kindsOf(
    name,
    needed,
    rivals.map((r) => r.name),
  );
  return { score: 0, kinds };
}

/** The gymkana's other stations that the words name as well as `name` or better, and how well. */
function rivalsOf(
  words: readonly string[],
  name: string,
  others: readonly string[],
  context: Context,
  mine: Grade,
) {
  return others.flatMap((o) => {
    if (o === name) return [];
    const g = grade(words, o, context);
    return compare(g, mine) >= 0 && !sameStructure(name, o) ? [{ name: o, grade: g }] : [];
  });
}

/** The fewest of the generic words left out that, written, make the name right («tendón», «arteria y vena»). */
function neededWords(
  mine: Grade,
  name: string,
  others: readonly string[],
  context: Context,
): string[] {
  const choices = subsets(mine.dropped).sort((a, b) => a.length - b.length);
  // All of them always are: another station with the name's very words would be the same structure.
  const enough = choices.find((chosen) => {
    const words = mine.alt.filter((t) => chosen.includes(t) || !mine.dropped.includes(t));
    const written = words.map((t) => t.word);
    const ctx = { ...context, alone: written.length === 1 };
    const g = grade(written, name, ctx);
    return isCorrect(g.score) && !rivalsOf(written, name, others, ctx, g).length;
  });
  return enough!.map((t) => t.word);
}

function subsets<T>(items: readonly T[]): T[][] {
  const out: T[][] = [[]];
  for (const item of items) for (const s of [...out]) out.push([...s, item]);
  return out.slice(1);
}
