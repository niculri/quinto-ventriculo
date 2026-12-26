// «Publicaciones» with real articles, tests and courses: uploading versions, what the students read after publishing,
// restoring or withdrawing one, and what was on the site before becoming the first version of each piece.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { AN, BC, article, catalog, quiz } from '../../tests/helpers/importFixtures';
import { closeAfterEachTest, createDatabase } from '../../tests/pglite';
import { applyAws } from '../testing';

closeAfterEachTest();
let db: PGlite;

const COURSE = {
  ...catalog.courses[1]!,
  semesterName: '2° Semestre',
  assessments: [catalog.assessments[1]!],
};
const NOTE = 'note:AP-BC-1';
const QUIZ = 'quiz:practica';
const note = (text: string) => article('AP-BC-1', BC, text, 1);
const test = (...prompts: string[]) => quiz('practica', BC, prompts);
type Test = ReturnType<typeof test>;

beforeEach(async () => {
  db = await createDatabase('content');
  await applyAws(db, 'content');
  await db.exec('set role service_role');
});

/** What the API's role may not do. */
async function asOwner(work: () => Promise<unknown>) {
  await db.exec('reset role');
  await work();
  await db.exec('set role service_role');
}

async function value<T>(sql: string, ...values: unknown[]): Promise<T> {
  const { rows } = await db.query<{ v: T }>(sql, values);
  return rows[0]?.v as T;
}

interface Added {
  item: string;
  version: number;
  created: boolean;
  status: string;
  summary: Record<string, unknown>;
  warnings: unknown[];
}
const add = (kind: string, document: { hash?: string; media?: string[]; [key: string]: unknown }) =>
  value<Added>(
    'select publishing.add_version($1) as v',
    JSON.stringify({
      kind,
      document,
      hash: document.hash,
      media: document.media ?? [],
      schemaVersion: 1,
      by: 'a',
    }),
  );

type Move = [id: string, from: number | null, to: number | null];
const publish = (...moves: Move[]) =>
  value<number>(
    `select publishing.publish($1, 'a', 'motivo') as v`,
    JSON.stringify(moves.map(([id, from, to]) => ({ id, from, to }))),
  );
const publishAll = async () => {
  await add('course', COURSE);
  await add('note', note('uno'));
  await add('quiz', test('¿Uno?', '¿Dos?'));
  await publish([QUIZ, null, 1], [NOTE, null, 1], ['course:biologia-celular', null, 1]);
};
const versions = () =>
  value<Record<string, [number, number]>>(
    'select jsonb_object_agg(right(id, 2), jsonb_build_array(version, answer_version)) as v from quiz_questions',
  );
const noteRow = () =>
  value<{ html: string; version: number; section: string }>(
    `select jsonb_build_object('html', document ->> 'html', 'version', version, 'section',
       (select body from note_sections where note_id = notes.id)) as v from notes`,
  );
const question = (q: Test, i: number) =>
  q.sections[0]!.groups[0]!.questions[i] as unknown as Record<string, unknown>;

/** Everything the students read, without the dates. */
const site = () =>
  value<unknown>(`select jsonb_build_object(
    'semesters', (select jsonb_agg(to_jsonb(x) order by number) from semesters x),
    'courses', (select jsonb_agg(to_jsonb(x) order by id) from courses x),
    'assessments', (select jsonb_agg(to_jsonb(x) order by id) from assessments x),
    'notes', (select jsonb_agg(to_jsonb(x) - 'updated_at' order by id) from notes x),
    'sections', (select jsonb_agg(to_jsonb(x) order by note_id, position) from note_sections x),
    'quizzes', (select jsonb_agg(to_jsonb(x) - 'updated_at' order by id) from quizzes x),
    'questions', (select jsonb_agg(to_jsonb(x) order by id) from quiz_questions x)) as v`);

describe('uploading', () => {
  it('leaves a version ready and nothing on the site', async () => {
    await add('course', COURSE);
    expect(await add('note', note('uno'))).toMatchObject({
      item: NOTE,
      version: 1,
      created: true,
      status: 'ready',
      summary: { whole: true, added: 1, changed: 0, removed: 0, answers: 0 },
    });
    expect(await value('select count(*)::int as v from notes')).toBe(0);
  });

  it('keeps nothing new of a document that is the newest version', async () => {
    await add('note', note('uno'));
    expect(await add('note', note('uno'))).toMatchObject({ version: 1, created: false });
    expect(await add('course', COURSE)).toMatchObject({ created: true });
    const dated = { ...COURSE.assessments[0]!, suggestedDate: null };
    expect(await add('course', { ...COURSE, assessments: [dated] })).toMatchObject({
      created: false,
    });
  });

  it('says what changes from what is live, and which answers stop counting', async () => {
    await publishAll();
    const next = test('¿Uno?', '¿Otra?', '¿Tres?');
    question(next, 0).explanation = 'Mejor explicada';
    expect(await add('quiz', { ...next, hash: 'h2' })).toMatchObject({
      version: 2,
      summary: { added: 1, changed: 2, removed: 0, answers: 1 },
    });
  });

  it('compares again what waits when another version is published', async () => {
    await publishAll();
    await add('note', note('dos'));
    await add('note', note('uno'));
    await publish([NOTE, 1, 2]);
    const waiting = await value(
      `select to_jsonb(v) as v from publishing.item_versions v where item_id = $1 and version = 3`,
      NOTE,
    );
    expect(waiting).toMatchObject({ status: 'ready', base_version: 2, summary: { changed: 1 } });
  });

  it('warns of an image taken off the site, which cannot be published', async () => {
    await add('course', COURSE);
    await db.query(`insert into publishing.withdrawn_images values ('notes/ap-bc-1.webp', 'r')`);
    const image = 'notes/ap-bc-1.webp';
    const added = await add('note', note('uno'));
    expect(added.warnings).toEqual([{ kind: 'withdrawn_image', image }]);
    await expect(publish([NOTE, null, 1])).rejects.toThrow('withdrawn_image');
  });

  it('refuses what is not a piece it knows, or without who sends it', async () => {
    await expect(add('book', { id: '1' })).rejects.toThrow('unsupported_kind');
    await expect(add('note', {})).rejects.toThrow('invalid_piece');
  });
});

describe('publishing', () => {
  it('writes the articles and the tests as the importer sent them', async () => {
    await publishAll();
    expect(await noteRow()).toEqual({ html: '<p>uno</p>', version: 1, section: 'uno' });
    expect(await versions()).toEqual({ q1: [1, 1], q2: [1, 1] });
    const theirs = await site();
    await db.exec(
      'reset role; truncate public.quizzes, public.notes cascade; delete from release_versions',
    );
    await db.query('select save_notes($1), save_quizzes($2)', [
      JSON.stringify([note('uno')]),
      JSON.stringify([test('¿Uno?', '¿Dos?')]),
    ]);
    const direct = JSON.stringify(await site()).replace(/_at": *"[^"]+"/g, '');
    expect(JSON.stringify(theirs).replace(/_at": *"[^"]+"/g, '')).toBe(direct);
  });

  it('gives back an old article with a new number, never one already used', async () => {
    await publishAll();
    await add('note', note('dos'));
    await publish([NOTE, 1, 2]);
    await publish([NOTE, 2, 1]);
    expect(await noteRow()).toEqual({ html: '<p>uno</p>', version: 3, section: 'uno' });
    await publish([NOTE, 1, null]);
    expect(await noteRow()).toBeUndefined();
    await publish([NOTE, null, 2]);
    expect(await noteRow()).toMatchObject({ html: '<p>dos</p>', version: 4 });
  });

  it('skips the number an undone publication gave', async () => {
    await publishAll();
    await asOwner(() => db.exec(`update release_versions set version = 7 where kind = 'note'`));
    await add('note', note('dos'));
    await publish([NOTE, 1, 2]);
    expect(await noteRow()).toMatchObject({ version: 8 });
  });

  it('keeps the students’ answers unless the question asks something else', async () => {
    await publishAll();
    const next = test('¿Uno?', '¿Otra?');
    question(next, 0).explanation = 'Mejor explicada';
    await add('quiz', { ...next, hash: 'h2' });
    await publish([QUIZ, 1, 2]);
    expect(await versions()).toEqual({ q1: [2, 1], q2: [2, 2] });
    await publish([QUIZ, 2, 1]);
    expect(await versions()).toEqual({ q1: [3, 1], q2: [3, 3] });
    await publish([QUIZ, 1, null]);
    await publish([QUIZ, null, 1]);
    expect(await versions()).toEqual({ q1: [3, 1], q2: [3, 3] });
    await publish([QUIZ, 1, null]);
    await publish([QUIZ, null, 2]);
    expect(await versions()).toEqual({ q1: [4, 1], q2: [4, 4] });
  });

  it('keeps the answers of a question that leaves its test and returns', async () => {
    await publishAll();
    await add('quiz', { ...test('¿Uno?'), hash: 'h2' });
    await publish([QUIZ, 1, 2]);
    expect(await versions()).toEqual({ q1: [1, 1] });
    await publish([QUIZ, 2, 1]);
    expect(await versions()).toEqual({ q1: [1, 1], q2: [1, 1] });
  });

  it('publishes nothing when an article goes without its course', async () => {
    await add('note', note('uno'));
    await add('course', COURSE);
    await expect(publish([NOTE, null, 1])).rejects.toThrow(`needs_course: ${NOTE}`);
    expect(await value('select publishing.last_publication() as v')).toBe(0);
    expect(
      await value('select live_version as v from publishing.items where id = $1', NOTE),
    ).toBeNull();
  });

  it('does not take away a course or an assessment with material', async () => {
    await publishAll();
    const course = 'course:biologia-celular';
    await expect(publish([course, 1, null])).rejects.toThrow(`has_material: ${course}`);
    await add('course', { ...COURSE, assessments: [] });
    await expect(publish([course, 1, 2])).rejects.toThrow(`has_material: ${course}`);
    await publish([NOTE, 1, null], [QUIZ, 1, null], [course, 1, null]);
    expect(await value('select count(*)::int as v from courses')).toBe(0);
  });

  it('moves the material of an assessment that leaves to the one that takes its place', async () => {
    await publishAll();
    const other = { ...COURSE.assessments[0]!, id: 'biologia-celular/otro' };
    await add('course', { ...COURSE, assessments: [other] });
    await add('note', { ...note('uno'), assessmentId: other.id, hash: 'n2' });
    await add('quiz', { ...test('¿Uno?', '¿Dos?'), assessmentId: other.id, hash: 'q2' });
    await publish([NOTE, 1, 2], [QUIZ, 1, 2], ['course:biologia-celular', 1, 2]);
    expect(await value('select array_agg(id) as v from assessments')).toEqual([other.id]);
    expect(await versions()).toEqual({ q1: [1, 1], q2: [1, 1] });
  });

  it('lets two articles, or two tests, swap their addresses', async () => {
    await publishAll();
    const second = { ...note('dos'), id: 'AP-BC-2', slug: 'otra', code: 'QV-BC-2' };
    const quiz2 = { ...test('¿Uno?'), id: 'otro', slug: 'otro', hash: 'o1' };
    await add('note', second);
    await add('quiz', quiz2);
    await publish(['note:AP-BC-2', null, 1], ['quiz:otro', null, 1]);
    const first = note('uno');
    await add('note', { ...first, slug: second.slug, code: second.code, hash: 's1' });
    await add('note', { ...second, slug: first.slug, code: first.code, hash: 's2' });
    await add('quiz', { ...test('¿Uno?', '¿Dos?'), slug: 'otro', hash: 's3' });
    await add('quiz', { ...quiz2, slug: 'practica', hash: 's4' });
    await publish([NOTE, 1, 2], ['note:AP-BC-2', 1, 2], [QUIZ, 1, 2], ['quiz:otro', 1, 2]);
    expect(await value('select jsonb_object_agg(id, slug) as v from notes')).toEqual({
      'AP-BC-1': 'otra',
      'AP-BC-2': first.slug,
    });
    expect(await value('select jsonb_object_agg(id, slug) as v from quizzes')).toEqual({
      practica: 'otro',
      otro: 'practica',
    });
  });

  it('can go back to a version that was skipped', async () => {
    await publishAll();
    await add('note', note('dos'));
    await add('note', note('tres'));
    await publish([NOTE, 1, 3]);
    await publish([NOTE, 3, 2]);
    expect(await noteRow()).toMatchObject({ html: '<p>dos</p>' });
  });

  it('says when two articles want the same address', async () => {
    await publishAll();
    await add('note', { ...note('dos'), id: 'AP-BC-2', code: 'QV-BC-2' });
    await expect(publish(['note:AP-BC-2', null, 1])).rejects.toThrow('address_taken: note:AP-BC-2');
  });

  it('leaves the books of the atlas for when they can be written', async () => {
    await db.exec(
      `insert into publishing.items (id, kind, title) values ('book:1', 'book', 'Libro')`,
    );
    await expect(publish(['book:1', null, 1])).rejects.toThrow('unsupported_kind: book:1');
  });
});

describe('adopting what is on the site', () => {
  it('makes it the first version of each piece, without touching it', async () => {
    const { semesters, courses, assessments } = catalog;
    await db.query('select sync_catalog($1), save_notes($2), save_quizzes($3)', [
      JSON.stringify({ semesters, courses, assessments }),
      JSON.stringify([note('uno'), article('AP-AN-1', AN, 'dos', 1)]),
      JSON.stringify([test('¿Uno?', '¿Dos?')]),
    ]);
    const before = await site();
    expect(await value(`select publishing.adopt('a') as v`)).toBe(5);
    expect(await value(`select publishing.adopt('a') as v`)).toBe(0);
    expect(await site()).toEqual(before);

    // The same material uploaded again is not a new version, and another one can go back to what there was.
    expect(await add('note', note('uno'))).toMatchObject({ version: 1, created: false });
    expect(await add('quiz', test('¿Uno?', '¿Dos?'))).toMatchObject({ created: false });
    expect(await add('course', COURSE)).toMatchObject({ created: false });
    await add('quiz', test('¿Uno?'));
    await publish([QUIZ, 1, 2]);
    await publish([QUIZ, 2, 1]);
    expect(await versions()).toEqual({ q1: [1, 1], q2: [1, 1] });
  });

  it('gives back exactly what there was, also when the upload came first', async () => {
    const other = article('AP-AN-1', AN, 'dos', 1);
    const parts = [
      { anchor: 'a', title: 'A', level: 2, text: 'x' },
      { anchor: 'a', title: 'A', level: 2, text: 'y' },
    ];
    const long = { ...note('uno'), subtitle: 'S', sections: parts, versionHash: undefined };
    await db.query('select sync_catalog($1), save_notes($2), save_quizzes($3)', [
      JSON.stringify(catalog),
      JSON.stringify([long, other]),
      JSON.stringify([test('¿Uno?', '¿Dos?')]),
    ]);
    const before = await site();
    const changed = { ...COURSE, name: 'Otro nombre', assessments: [COURSE.assessments[0]!] };
    expect(await add('note', note('otro'))).toMatchObject({ version: 2, created: true });
    expect(await add('quiz', test('¿Otra?'))).toMatchObject({ version: 2, created: true });
    expect(await add('course', changed)).toMatchObject({ version: 2, created: true });
    expect(await value(`select publishing.adopt('a') as v`)).toBe(2);
    const course = 'course:biologia-celular';
    await publish([NOTE, 1, 2], [QUIZ, 1, 2], [course, 1, 2]);
    expect(await site()).not.toEqual(before);
    await publish([NOTE, 2, 1], [QUIZ, 2, 1], [course, 2, 1]);
    const plain = (x: unknown) => JSON.stringify(x).replace(/"(answer_)?version": ?\d+/g, '');
    expect(plain(await site())).toBe(plain(before));
  });
});
