// «Atlas anatomía» with the real export in PGlite: the decks' labels against their plates, the time of a search and
// students' searches against the reference in Python. Without the private material or python3, it is skipped.
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  CloudPlates,
  buildPlates,
  materialPath,
  privateMaterial,
  readPlates,
  realMaterialHere,
} from '@qv/importer';
import type { PlatesBundle } from '@qv/importer';
import { PlateSearchResponse } from '@qv/schema/plates';
import { serviceRpc } from '../helpers/importFixtures';
import { createDatabase } from '../pglite';

const PRIVATE = privateMaterial();
const REAL = PRIVATE.config?.plates;
const [PAIRS_FILE = '', PAIRS_FN = ''] = (REAL?.pairs ?? '').split(':');
const PAIRS = REAL ? materialPath(PRIVATE.root, PAIRS_FILE) : '';
const REFERENCE = REAL ? materialPath(PRIVATE.root, REAL.reference) : '';

const hasPython = (() => {
  try {
    execFileSync('python3', ['--version']);
    return true;
  } catch {
    return false;
  }
})();
const available = !!REAL && hasPython && realMaterialHere([PAIRS, REFERENCE]);

const python = (code: string, args: string[]) =>
  JSON.parse(
    execFileSync('python3', ['-c', code, ...args], {
      cwd: dirname(args[0]!),
      maxBuffer: 1 << 28,
      encoding: 'utf8',
    }),
  ) as unknown;

const LOAD = `
import importlib.util, json, re, sys, unicodedata
def load(path):
    sys.path.insert(0, path.rsplit('/', 1)[0])
    spec = importlib.util.spec_from_file_location('m', path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m
`;

/** The reference search: what it corrected and every plate with its score and marks. */
const REFERENCE_RUN = `${LOAD}
R = load(sys.argv[1])
plates = R.cargar(sys.argv[2])
out = {}
for q in json.loads(sys.argv[3]):
    found, corrected = R.buscar(plates, q, con_correccion=True)
    out[q] = [corrected, [[x['lamina'], round(x['puntaje'], 2), sorted(x['marcas'])] for x in found]]
for q in json.loads(sys.argv[4]):
    found, corrected = R.buscar(plates, q, con_correccion=True, corrige=False)
    out['literal:' + q] = [corrected, [[x['lamina'], round(x['puntaje'], 2), sorted(x['marcas'])] for x in found]]
print(json.dumps(out))
`;

/** What else the reference searches, for each [query, what was searched]. */
const REFERENCE_SYNONYMS = `${LOAD}
R = load(sys.argv[1])
plates = R.cargar(sys.argv[2])
print(json.dumps([R.sinonimos(plates, q, real) for q, real in json.loads(sys.argv[3])]))
`;

type ReferenceAnswer = [string | null, [string, number, number[]][]];

/**
 * The reference takes some twenty seconds a search, so it runs in every core and, with QV_REFERENCE_CACHE=<folder>,
 * each answer is kept there. Whoever names the folder empties it when the export, the script or the vocabulary change
 * (the private repository's workflow does, by their fingerprint).
 */
async function referenceSearches(queries: string[], literal: string[]) {
  const folder = process.env.QV_REFERENCE_CACHE;
  if (folder) mkdirSync(folder, { recursive: true });
  const fileOf = (key: string) =>
    join(folder!, `${createHash('sha256').update(key).digest('hex').slice(0, 32)}.json`);
  const answers: Record<string, ReferenceAnswer> = {};
  const missing: string[] = [];
  for (const key of [...queries, ...literal.map((q) => `literal:${q}`)]) {
    if (folder && existsSync(fileOf(key)))
      answers[key] = JSON.parse(readFileSync(fileOf(key), 'utf8')) as ReferenceAnswer;
    else missing.push(key);
  }
  const next = async (): Promise<void> => {
    const keys = missing.splice(0, 4);
    if (!keys.length) return;
    const typed = keys.filter((k) => !k.startsWith('literal:'));
    const asTyped = keys.filter((k) => k.startsWith('literal:')).map((k) => k.slice(8));
    const { stdout } = await promisify(execFile)(
      'python3',
      ['-c', REFERENCE_RUN, REFERENCE, exportDir, JSON.stringify(typed), JSON.stringify(asTyped)],
      { cwd: dirname(REFERENCE), maxBuffer: 1 << 28, encoding: 'utf8' },
    );
    for (const [key, answer] of Object.entries(
      JSON.parse(stdout) as Record<string, ReferenceAnswer>,
    )) {
      answers[key] = answer;
      if (folder) writeFileSync(fileOf(key), JSON.stringify(answer));
    }
    await next();
  };
  await Promise.all(Array.from({ length: availableParallelism() }, next));
  return answers;
}

const REFERENCE_VOCABULARY = `${LOAD}
R = load(sys.argv[1])
print(json.dumps([R.SINONIMOS, R.SIGLAS, R.ABREV, sorted(R.CONOCIDAS), sorted(R.FUNCION), sorted(R.DISTINTIVAS),
                  R.RELACIONADAS]))
`;

let db: PGlite;
let bundle: PlatesBundle;
let exportDir = '';
let importMs = 0;
let normalizeBatchMs = 0;
const longestCall: Record<string, number> = {};

const search = async (
  q: string,
  books: string[] | null,
  after: number,
  max: number,
  literal = false,
) => {
  const r = await db.transaction(async (tx) => {
    await tx.exec('set local role service_role');
    return tx.query<{ r: unknown }>('select public.search_plates($1, $2, null, $3, $4, $5) as r', [
      q,
      books,
      after,
      max,
      literal,
    ]);
  });
  return PlateSearchResponse.parse(r.rows[0]!.r);
};

async function everyResult(q: string, literal = false) {
  const out: [string, number, number[]][] = [];
  const lines: string[] = [];
  let corrected: string | null = null;
  let similar = 0;
  let synonyms: unknown = null;
  for (let after: number | null = 0; after !== null; ) {
    const page = await search(q, null, after, 60, literal);
    corrected = page.corrected;
    similar = page.similar;
    synonyms = page.synonyms;
    out.push(
      ...page.plates.map((p): [string, number, number[]] => [
        p.id,
        p.score,
        p.marks.map((m) => m.id),
      ]),
    );
    lines.push(...page.plates.filter((p) => !p.similar).flatMap((p) => p.hits.map((h) => h.text)));
    after = page.next;
  }
  return [corrected, out, lines, similar, synonyms] as const;
}

const percentile = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;
};

const firstPage = async (q: string, books: string[] | null) => {
  const start = performance.now();
  const page = await search(q, books, 0, 60);
  return { page, ms: performance.now() - start };
};

/**
 * The times of the first page, steady: a search over the limit is timed twice more and keeps the fastest, so that a
 * moment the machine is busy (another test run, the e2e) does not count as the search's.
 */
async function steadyTimes(searches: [string, string[] | null, number][], limit: number) {
  const times: number[] = [];
  for (const [q, books, ms] of searches) {
    let best = ms;
    for (let i = 0; i < 2 && best >= limit; i++)
      best = Math.min(best, (await firstPage(q, books)).ms);
    times.push(best);
  }
  return times;
}

/** Generic queries for what the vocabulary of the deck labels does not try: optional words only, the current names. */
const EXTRA_QUERIES = [
  'teres major',
  'latisimo del dorso',
  'v par',
  'fosa poplitea',
  'musculo hueso',
  'proceso espinoso',
  'procesos transversos',
  'cabeza de la fibula',
];

/** Searches a student asks to see as typed («Buscar en cambio …»): nothing corrected, the rest as always. */
const LITERAL_QUERIES = [
  'conduto torácico',
  'nervo vago',
  'prancreas',
  'arteria carótida esterna',
  'sella turcica',
  'ligamento colateral del dedoo',
  'musculo bicpes braquial',
];

/**
 * Searches with a mistake a student makes: a word of the labels of five letters or more with one letter dropped,
 * doubled, swapped with the next or changed by how it sounds, plus the word after it. Deterministic: every 40th term.
 */
function misspelled(b: PlatesBundle) {
  const sounds: [RegExp, string][] = [
    [/v/, 'b'],
    [/b/, 'v'],
    [/ll/, 'y'],
    [/c([ei])/, 's$1'],
    [/z/, 's'],
    [/h/, ''],
  ];
  const out: string[] = [];
  const terms = b.plates.flatMap((p) => p.terms.map((t) => t.text));
  for (let i = 0; i < terms.length; i += 40) {
    const words = terms[i]!.toLowerCase()
      .split(/[^a-záéíóúñü]+/)
      .filter((w) => w.length >= 5);
    const w = words[0];
    if (!w) continue;
    const k = i % 5;
    const j = 1 + (i % (w.length - 2));
    const sound = sounds.find(([re]) => re.test(w));
    const wrong =
      k === 0
        ? w.slice(0, j) + w.slice(j + 1)
        : k === 1
          ? w.slice(0, j) + w[j]! + w.slice(j)
          : k === 2
            ? w.slice(0, j) + w[j + 1]! + w[j]! + w.slice(j + 2)
            : sound
              ? w.replace(sound[0], sound[1])
              : w.slice(0, j) + 'x' + w.slice(j + 1);
    out.push([wrong, words[1]].filter(Boolean).join(' '));
  }
  return [...new Set(out)];
}

describe.skipIf(!available)('«Atlas anatomía» with the real export', () => {
  beforeAll(async () => {
    const source = await readPlates(PRIVATE.content!, PRIVATE.root);
    exportDir = source.folder;
    bundle = (await buildPlates(source)).bundle;
    db = await createDatabase('content');
    const store = { has: async () => true, put: async () => {} };
    const start = performance.now();
    const rpc = serviceRpc(() => db, []);
    const timed: typeof rpc = {
      rpc: async (fn, args) => {
        const t = performance.now();
        const r = await rpc.rpc(fn, args);
        longestCall[fn] = Math.max(longestCall[fn] ?? 0, performance.now() - t);
        return r;
      },
    };
    await new CloudPlates({ db: timed, store }).save(bundle, new Map());
    importMs = performance.now() - start;
    const batch = performance.now();
    await db.query(
      'select count(public.plate_normalize(t.text)) from (select x.text from public.plate_terms x limit 5000) t',
    );
    normalizeBatchMs = performance.now() - batch;
  }, 600_000);

  it('the labels of the decks find their plate, in the time a search may take', async () => {
    const pairs = python(`${LOAD}\nprint(json.dumps(getattr(load(sys.argv[1]), sys.argv[2])()))`, [
      PAIRS,
      PAIRS_FN,
    ]) as [string, string, string | number][];
    const byCode = new Map(
      bundle.plates
        .filter((p) => p.plateCode)
        .map((p) => [`${p.bookId}:${String(p.plateCode)}`, p.id]),
    );
    const byPage = new Map(bundle.plates.map((p) => [`${p.bookId}:${p.pdfPage}`, p.id]));
    // By book: the labels whose plate is found, how many labels, and how many found as they are (not similar).
    const found: Record<string, [number, number, number]> = {};
    const timed: [string, string[] | null, number][] = [];
    for (const [text] of pairs.slice(0, 50)) await firstPage(text, null);
    for (const [text, book, dest] of pairs) {
      const target = byCode.get(`${book}:${dest}`) ?? byPage.get(`${book}:${dest}`);
      if (!target) continue;
      const q = text.replace(/\s*\(.*?\)/g, '');
      const tally = (found[book] ??= [0, 0, 0]);
      tally[1]++;
      for (let after: number | null = 0; after !== null; ) {
        const start = performance.now();
        const page = await search(q, [book], after, 60);
        if (after === 0) timed.push([q, [book], performance.now() - start]);
        const hit = page.plates.find((p) => p.id === target);
        if (hit) {
          tally[0]++;
          if (!hit.similar) tally[2]++;
          break;
        }
        after = page.next;
      }
    }
    const shares = Object.fromEntries(Object.entries(found).map(([b, [hit, n]]) => [b, hit / n]));
    const exactShares = Object.fromEntries(
      Object.entries(found).map(([b, [, n, exact]]) => [b, exact / n]),
    );
    const limit = REAL!.expect.p95Ms;
    const times = await steadyTimes(timed, limit);
    const p95 = percentile(times, 95);
    // Every beginning of three letters of a word, as a student types it, in every book.
    const prefixes = new Set(
      bundle.plates.flatMap((p) =>
        p.terms.flatMap((t) =>
          t.text
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .split(/[^a-z]+/)
            .filter((w) => w.length >= 4)
            .map((w) => w.slice(0, 3)),
        ),
      ),
    );
    const typed: [string, null, number][] = [];
    for (const q of prefixes) typed.push([q, null, (await firstPage(q, null)).ms]);
    const prefixP95 = percentile(await steadyTimes(typed, limit), 95);
    // The costliest queries the API lets through: twelve acronyms of two meanings (more words are not searched),
    // twelve words that are in no atlas, each with candidates for the correction to try, twelve common words
    // misspelled, whose candidates find plates one by one but never all together, and acronyms that end in a
    // letter, which also opens the layer of the letter as the beginning of a word.
    const costly = [
      'aci '.repeat(12),
      'zul bax kel dor fim gup hak jol lun mip nor pek',
      'artria vna nervo musclo huso ligmento tendn cartlago gangio glandla condcto ram',
      `${'aci '.repeat(11)}v`,
      'aci lcm lcl art aci lcm lcl art aci lcm lcl v',
    ];
    const longest: number[] = [];
    for (const q of costly)
      longest.push(...(await steadyTimes([[q, null, (await firstPage(q, null)).ms]], limit)));
    const unusedStart = performance.now();
    await db.query('select public.plate_unused_words()');
    const unusedWordsMs = performance.now() - unusedStart;
    // The figures, for whoever measures: QV_PLATES_REPORT=<file>.
    if (process.env.QV_PLATES_REPORT) {
      const figures = {
        pairs: pairs.length,
        importMs,
        normalizeBatchMs,
        longestCall,
        found,
        shares,
        exactShares,
        p50: percentile(times, 50),
        p95,
        prefixes: prefixes.size,
        prefixP95,
        longestQueryMs: longest,
        unusedWordsMs,
      };
      writeFileSync(process.env.QV_PLATES_REPORT, JSON.stringify(figures, null, 1));
    }
    for (const [b, min] of Object.entries(REAL!.expect.found))
      expect(shares[b], b).toBeGreaterThanOrEqual(min);
    for (const [b, min] of Object.entries(REAL!.expect.foundExact ?? {}))
      expect(exactShares[b], `${b}, without the similar plates`).toBeGreaterThanOrEqual(min);
    expect(p95).toBeLessThan(limit);
    expect(prefixP95).toBeLessThan(limit);
    expect(longest[0]).toBeLessThan(limit * 2);
    expect(longest[1]).toBeLessThan(limit);
    expect(longest[2]).toBeLessThan(limit);
    expect(longest[3]).toBeLessThan(limit);
    expect(longest[4]).toBeLessThan(limit);
  }, 1_800_000);

  it('what students search gives what the reference gives: the correction, the same plates, scores and marks', async () => {
    const outcomes = REAL!.outcomes ?? {};
    const queries = [...new Set([...REAL!.queries, ...Object.keys(outcomes), ...EXTRA_QUERIES])];
    const reference = await referenceSearches(queries, LITERAL_QUERIES);
    const shown: Record<string, unknown> = {};
    const synonyms: [string, string, unknown][] = [];
    for (const q of queries) {
      const [corrected, mine, lines, similar, names] = await everyResult(q);
      synonyms.push([q, corrected ?? q, names]);
      const want: NonNullable<(typeof outcomes)[string]> = outcomes[q] ?? {};
      expect(mine.length, q).toBeGreaterThanOrEqual(want.min ?? 1);
      expect(mine.length, q).toBeLessThanOrEqual(want.max ?? Infinity);
      expect([corrected, mine], q).toEqual(reference[q]);
      shown[q] = {
        corrected,
        total: mine.length,
        similar,
        first: mine.slice(0, 3).map(([id]) => id),
      };
      if (want.corrected !== undefined) expect(corrected, q).toBe(want.corrected);
      if (want.exact !== undefined) expect(mine.length - similar, q).toBe(want.exact);
      if (want.first)
        expect(
          mine.slice(0, want.first.length).map(([id]) => id),
          q,
        ).toEqual(want.first);
      if (want.notFound) {
        const bad = new RegExp(want.notFound, 'i');
        expect(
          lines.filter((l) => bad.test(l)),
          q,
        ).toEqual([]);
      }
    }
    // With a correction the line starts with the corrected name, so the list leaves it out (the prototype repeats it).
    const want = python(REFERENCE_SYNONYMS, [
      REFERENCE,
      exportDir,
      JSON.stringify(synonyms.map(([, real]) => [real, real])),
    ]) as unknown[];
    synonyms.forEach(([q, , names], i) => expect(names, `synonyms: ${q}`).toEqual(want[i]));
    for (const q of LITERAL_QUERIES) {
      const [corrected, mine] = await everyResult(q, true);
      expect(corrected, q).toBeNull();
      expect([corrected, mine], `literal: ${q}`).toEqual(reference[`literal:${q}`]);
    }
    if (process.env.QV_PLATES_QUERIES)
      writeFileSync(process.env.QV_PLATES_QUERIES, JSON.stringify(shown, null, 1));
    // (two hours: with the 22 books of phase 7, the ~170 searches take about twenty seconds each)
  }, 7_200_000);

  it('the reference reads the vocabulary of the content: synonyms in order, acronyms, abbreviations, known words and those of the similar results', () => {
    const v = bundle.vocabulary;
    expect(python(REFERENCE_VOCABULARY, [REFERENCE])).toEqual([
      v.synonyms,
      v.acronyms,
      v.abbreviations,
      [...v.known].sort(),
      [...v.functionWords].sort(),
      [...v.distinctive].sort(),
      v.related,
    ]);
  });

  it('a misspelled search takes the time a search may take, and corrects what it should', async () => {
    const typed = misspelled(bundle);
    for (const q of typed.slice(0, 20)) await firstPage(q, null);
    const timed: [string, null, number][] = [];
    let fixed = 0;
    for (const q of typed) {
      const { page, ms } = await firstPage(q, null);
      timed.push([q, null, ms]);
      if (page.corrected !== null) fixed++;
    }
    const p95 = percentile(await steadyTimes(timed, REAL!.expect.p95Ms), 95);
    if (process.env.QV_PLATES_TYPO_REPORT) {
      writeFileSync(
        process.env.QV_PLATES_TYPO_REPORT,
        JSON.stringify({ queries: typed.length, corrected: fixed, p95 }, null, 1),
      );
    }
    expect(fixed / typed.length).toBeGreaterThan(0.8);
    expect(p95).toBeLessThan(REAL!.expect.p95Ms);
  }, 1_800_000);
});
