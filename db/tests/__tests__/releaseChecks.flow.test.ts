// The draft's new texts and images for the review list in one call: the same as every page of the old functions put
// together, reading the big tables once instead of once a page, only for the service role, and reading only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { CloudTarget } from '@qv/importer';
import type { MediaStore } from '@qv/importer';
import { ContentBundle, ReleaseCheckInputs } from '@qv/schema';
import {
  AN,
  BC,
  ankiNote,
  article,
  everything,
  image,
  quiz,
  serviceRpc,
} from '../helpers/importFixtures';
import type { Parts } from '../helpers/importFixtures';
import { saveParts } from '../helpers/content';
import { createDatabase, closeAfterEachTest } from '../pglite';
import { queriesOn } from '../helpers/queries';
import type { Queryable } from '../helpers/queries';

closeAfterEachTest();

let db: PGlite;
const store: MediaStore = { has: async () => true, put: async () => {} };
const published = new CloudTarget({ db: serviceRpc(() => db, []), store });
const draft = new CloudTarget({ db: serviceRpc(() => db, [], 'draft'), store });
const { q, service, asService } = queriesOn(() => db);

const E2E = join(import.meta.dirname, '..', '..', '..', 'apps', 'web', 'e2e', 'content');
const BIG = ['anki_cards', 'anki_notes', 'quiz_questions', 'notes'];
/** The pages the panel used to ask: texts 500 at a time, images 40. */
const TEXTS_PAGE = 500;
const MEDIA_PAGE = 40;

const one = async <T>(tx: Queryable, sql: string, params: unknown[] = []) =>
  (await tx.query<{ r: T }>(sql, params)).rows[0]!.r;

const checkInputs = (tx: Queryable) =>
  one<unknown>(tx, 'select public.release_check_inputs() as r').then((r) =>
    ReleaseCheckInputs.parse(r),
  );

/** Every page of release_texts() and release_media(), as the panel read them, and how many calls it took. */
async function oldPages(tx: Queryable, textsPage = TEXTS_PAGE, mediaPage = MEDIA_PAGE) {
  const texts: unknown[] = [];
  const media: string[] = [];
  let calls = 0;
  for (let after: string | null = null; ; ) {
    const r: { items: unknown[]; next: string | null } = await one(
      tx,
      'select public.release_texts($1, $2) as r',
      [after, textsPage],
    );
    calls += 1;
    texts.push(...r.items);
    after = r.next;
    if (!after) break;
  }
  for (let after: string | null = null; ; ) {
    const r: { keys: string[]; next: string | null } = await one(
      tx,
      'select public.release_media($1, $2) as r',
      [after, mediaPage],
    );
    calls += 1;
    media.push(...r.keys);
    after = r.next;
    if (!after) break;
  }
  return { inputs: { texts, media }, calls };
}

/** How many times `run` reads the big tables whole (sequential scans), as the service role, in one transaction. */
function scansOf(run: (tx: Queryable) => Promise<unknown>) {
  const counts = `select coalesce(sum(pg_stat_get_xact_numscans(c.oid)), 0)::int as r
                    from pg_class c join pg_namespace n on n.oid = c.relnamespace
                   where n.nspname in ('public', 'draft') and c.relname = any ($1)`;
  return asService(async (tx) => {
    const before = await one<number>(tx, counts, [BIG]);
    await run(tx);
    return (await one<number>(tx, counts, [BIG])) - before;
  });
}

/** A whole assessment in the draft: 1,500 new cards with their images and a test of 1,200 new questions. */
function bigDraft(): Parts {
  const p = everything();
  p.notes[0] = article('AP-BC-C2-08', BC, 'Transcripción corregida', 1);
  p.notes.push(article('AP-BC-C2-10', BC, 'Núcleo', 3));
  p.quizzes[0] = quiz(
    'practica-bc',
    BC,
    Array.from({ length: 1200 }, (_, i) => `¿Pregunta ${i}?`),
  );
  for (let i = 0; i < 1500; i++) {
    const n = ankiNote(`nueva-${i}`, AN, `nueva ${i}`);
    const img = `<img data-media="${n.media[0]!}">`;
    p.ankiNotes.push({ ...n, cards: n.cards.map((c) => ({ ...c, backHtml: c.backHtml + img })) });
  }
  // (and a card that changes and brings an image)
  const old = p.ankiNotes[0]!;
  p.ankiNotes[0] = {
    ...old,
    hash: `${old.hash}+`,
    cards: old.cards.map((c) => ({
      ...c,
      backHtml: `${c.backHtml}<img data-media="cards/otra.webp">`,
    })),
  };
  return p;
}

describe('release_check_inputs()', () => {
  beforeEach(async () => {
    db = await createDatabase('content');
  });

  it('gives what every page of the old functions gives, in the same order, for the e2e draft', async () => {
    const bundleAt = (path: string) => ContentBundle.parse(JSON.parse(readFileSync(path, 'utf8')));
    const media = (b: ContentBundle) =>
      new Map(
        [...b.notes, ...b.quizzes, ...b.ankiNotes]
          .flatMap((x) => x.media)
          .map((k) => [k, image(k)]),
      );
    const pub = bundleAt(join(E2E, 'content.json'));
    const dra = bundleAt(join(E2E, 'draft', 'content.json'));
    await published.save(pub, media(pub));
    await db.query('select public.reset_draft()');
    await draft.save(dra, media(dra), { notes: true, decks: true, tests: true, unpublished: [] });
    const now = await asService(checkInputs);
    expect(now.texts.length).toBeGreaterThan(0);
    // (tiny pages: every key a page boundary)
    expect(now).toEqual((await asService((tx) => oldPages(tx, 1, 1))).inputs);
  });

  it('an empty draft has nothing to check', async () => {
    await saveParts(published, everything());
    await service('select public.reset_draft()');
    expect(await asService(checkInputs)).toEqual({ texts: [], media: [] });
  });

  it('a whole assessment: the same answer, in one call that reads the big tables as much as one old page', async () => {
    await saveParts(published, everything());
    await service('select public.reset_draft()');
    await saveParts(draft, bigDraft());
    await q('analyze');
    const old = await asService((tx) => oldPages(tx));
    const now = await asService(checkInputs);
    expect(now).toEqual(old.inputs);
    expect(now.media).toHaveLength(1501);
    expect(now.media).toContain('cards/otra.webp');
    expect(now.texts.length).toBeGreaterThan(1200);
    // 3 pages of texts and 38 of images, each comparing the whole draft again
    expect(old.calls).toBe(41);
    const firstPages = await scansOf(async (tx) => {
      await tx.query('select public.release_texts(null, $1)', [TEXTS_PAGE]);
      await tx.query('select public.release_media(null, $1)', [MEDIA_PAGE]);
    });
    const allOld = await scansOf((tx) => oldPages(tx));
    const once = await scansOf(checkInputs);
    expect(once).toBeLessThanOrEqual(firstPages);
    expect(allOld).toBeGreaterThanOrEqual(20 * once);
  });

  it('only reads, and only the service role may call it', async () => {
    expect(
      await q(`select provolatile, prosecdef from pg_proc where proname = 'release_check_inputs'`),
    ).toEqual([{ provolatile: 's', prosecdef: true }]);
    await saveParts(published, everything());
    await service('select public.reset_draft()');
    for (const role of ['anon', 'authenticated']) {
      await expect(
        db.transaction(async (tx) => {
          await tx.exec(`set local role ${role}`);
          await tx.query('select public.release_check_inputs()');
        }),
      ).rejects.toThrow(/permission denied/);
    }
    expect(await asService(checkInputs)).toEqual({ texts: [], media: [] });
  });

  it('the draft does not copy it, and nothing of the draft is left unwatched', async () => {
    expect(
      await q(`select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                     where n.nspname = 'draft' and p.proname = 'release_check_inputs'`),
    ).toEqual([]);
    expect(await q('select * from public.draft_drift()')).toEqual([]);
  });

  it('the articles: a removed one has no texts, a changed one gives its title line and each section', async () => {
    await saveParts(published, everything());
    await service('select public.reset_draft()');
    const p = everything();
    p.notes = [article('AP-BC-C2-08', BC, 'Se revisó el texto', 1), p.notes[2]!];
    await saveParts(draft, p);
    const { texts } = await asService(checkInputs);
    expect(texts.map((t) => [t.kind, t.key, t.assessmentId])).toEqual([
      ['article', 'a:AP-BC-C2-08#', BC],
      ['article', 'a:AP-BC-C2-08#00000', BC],
    ]);
    expect(texts[1]!.text).toContain('Se revisó el texto');
  });
});
