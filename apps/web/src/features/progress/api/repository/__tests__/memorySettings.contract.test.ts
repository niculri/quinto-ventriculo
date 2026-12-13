// The in-memory study repository against the users database: preferences, presets, each deck's preset and activation,
// and each assessment's options, compared after the Supabase adapter's translation.
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@qv/db-types/users';
import { createDatabase } from '@qv/db/testing';
import { fakeSupabase, signIn } from '@qv/db/postgrest';
import {
  AssessmentSetting,
  DeckActivation,
  DeckSetting,
  StudyPreferences,
  UserPreset,
} from '@qv/schema/user';
import { beforeAll, describe, expect, it } from 'vitest';
import { DATABASE_TIMEOUT, onBoth } from '../../../../../test/contract';
import { DECK, HOUR, inShape, iso, OTHER_DECK } from '../../../../../test/studyContract';
import { localStudyRepository } from '../memory';
import { defaultPreferences } from '../model';
import type { StudyRepository } from '../port';
import { supabaseStudyRepository } from '../supabase';
import { preferencesPatch } from '@qv/study';

type PGlite = Awaited<ReturnType<typeof createDatabase>>;
let db: PGlite;
let n = 0;
beforeAll(async () => {
  db = await createDatabase('users');
}, DATABASE_TIMEOUT);

async function pair(storage: Storage | null = null) {
  const me = await signIn(db, `estudiante${++n}@ug.uchile.cl`);
  const rest = fakeSupabase(db, () => me);
  return {
    sql: supabaseStudyRepository(createClient<Database>(rest.url, rest.key, rest.options)),
    memory: localStudyRepository(storage),
    me,
  };
}

const sorted = <T extends { deckId: string }>(list: T[]) =>
  [...list].sort((a, b) => a.deckId.localeCompare(b.deckId));

describe('preferences and presets', () => {
  it('saved and read back; one replacement per author preset; an edit keeps its place; a deleted one leaves its decks', async () => {
    const { sql, memory } = await pair();
    const ids = new Map<StudyRepository, string[]>();
    const keep = async (r: StudyRepository, p: Promise<{ id: string }>) => {
      const saved = await p;
      ids.set(r, [...(ids.get(r) ?? []), saved.id]);
      return saved;
    };
    const id = (r: StudyRepository, i: number) => ids.get(r)![i]!;
    const prefs = {
      ...defaultPreferences('America/Santiago'),
      semester: 2,
      addedCourses: ['c1'],
      dismissed: ['tip'],
    };
    const got = await onBoth(
      sql,
      memory,
      [
        (r) => r.preferences(),
        (r) => r.savePreferences(preferencesPatch(null, prefs)),
        (r) =>
          r.savePreferences({
            dayStartsAt: 5,
            fullAnki: true,
            dismissed: { add: ['b'], remove: ['tip'] },
            completedCourses: { add: ['c1', 'c2'], remove: [] },
          }),
        (r) => r.preferences(),
        (r) => r.presets(),
        (r) =>
          keep(r, r.savePreset({ name: 'Mío', replaces: 'author-1', config: { newPerDay: 10 } })),
        (r) => keep(r, r.savePreset({ name: 'Otro', replaces: null, config: { steps: [1, 10] } })),
        (r) =>
          r.savePreset({
            id: id(r, 0),
            name: 'Mío 2',
            replaces: 'author-1',
            config: { newPerDay: 15 },
          }),
        (r) => r.presets(),
        (r) => r.setDeckPreset(DECK, { presetId: id(r, 1) }),
        (r) => r.setDeckPreset(OTHER_DECK, { authorPreset: 'author-2' }),
        (r) => r.setDeckPreset('1003', { presetId: id(r, 0) }),
        (r) => r.setDeckPreset('1003', null),
        async (r) => sorted(await r.deckSettings()),
        (r) => r.deletePreset(id(r, 1)),
        async (r) => ({ presets: await r.presets(), decks: sorted(await r.deckSettings()) }),
      ],
      inShape,
    );
    expect(got.memory).toEqual(got.sql);
    expect(got.raw.sql[3]).toMatchObject({ addedCourses: [], completedCourses: ['c1', 'c2'] });
    for (const side of [got.raw.sql, got.raw.memory]) {
      expect(StudyPreferences.parse(side[3])).toBeTruthy();
      expect(UserPreset.array().parse(side[8])).toBeTruthy();
      expect(DeckSetting.array().parse(side[13])).toBeTruthy();
    }
  });

  // The database refuses a second replacement of an author's preset with its own message (a unique constraint).
  it('a second replacement of the same author preset is refused', async () => {
    const { sql, memory } = await pair();
    const steps = [
      (r: StudyRepository) => r.savePreset({ name: 'Mío', replaces: 'author-1', config: {} }),
      (r: StudyRepository) => r.savePreset({ name: 'Otro', replaces: 'author-1', config: {} }),
    ];
    const got = await onBoth(sql, memory, steps);
    for (const side of [got.sql, got.memory] as { error?: string }[][]) {
      expect(side[1]?.error).toMatch(/^No se pudo guardar las opciones: /);
    }
  });

  it('what is turned on, and each assessment’s options', async () => {
    const { sql, memory } = await pair();
    const setAt = iso(Date.now() - HOUR);
    const got = await onBoth(
      sql,
      memory,
      [
        (r) => r.setDeckActivations([{ deckId: DECK, active: true }]),
        (r) => r.setDeckActivations([{ deckId: OTHER_DECK, active: true }]),
        (r) => r.setDeckActivations([{ deckId: DECK, active: false }]),
        async (r) => sorted(await r.deckActivations()),
        (r) => r.saveAssessmentSetting({ ...noDate(DECK), newPerDay: 20 }),
        (r) =>
          r.saveAssessmentSetting({
            deckId: OTHER_DECK,
            newPerDay: null,
            examDate: '2026-12-01',
            finalReviewDays: 7,
            examDateSetAt: setAt,
          }),
        (r) => r.saveAssessmentSetting({ ...noDate(OTHER_DECK), newPerDay: 5 }),
        async (r) => sorted(await r.assessmentSettings()),
      ],
      inShape,
    );
    expect(got.memory).toEqual(got.sql);
    for (const side of [got.raw.sql, got.raw.memory]) {
      expect(DeckActivation.array().parse(side[3])).toBeTruthy();
      expect(AssessmentSetting.array().parse(side[7])).toBeTruthy();
    }
  });
});

describe('the regions and sources of an assessment’s gymkana', () => {
  it('are saved with the rest, and a save without them keeps those chosen before', async () => {
    const { sql, memory } = await pair();
    const got = await onBoth(
      sql,
      memory,
      [
        (r) => r.saveAssessmentSetting({ ...noDate(DECK), newPerDay: 20 }),
        async (r) => await r.assessmentSettings(),
        (r) =>
          r.saveAssessmentSetting({
            ...noDate(DECK),
            newPerDay: 20,
            priorities: [1],
            regions: ['brazo'],
            sources: ['Libro', 'Fotos'],
          }),
        (r) => r.saveAssessmentSetting({ ...noDate(DECK), newPerDay: 10, regions: ['mano'] }),
        async (r) => await r.assessmentSettings(),
      ],
      inShape,
    );
    expect(got.memory).toEqual(got.sql);
    expect(got.raw.sql[1]).toEqual([expect.objectContaining({ deckId: DECK })]);
    expect((got.raw.sql[1] as object[])[0]).not.toHaveProperty('regions');
    expect(got.raw.sql[4]).toEqual([
      expect.objectContaining({
        newPerDay: 10,
        priorities: [1],
        regions: ['mano'],
        sources: ['Libro', 'Fotos'],
      }),
    ]);
  });
});

describe('a week and its topics, saved in one request', () => {
  it('inserts and updates several rows at once', async () => {
    const { sql, memory } = await pair();
    const got = await onBoth(sql, memory, [
      (r) => r.setDeckActivations([{ deckId: DECK, active: true }]),
      (r) =>
        r.setDeckActivations([
          { deckId: DECK, active: false },
          { deckId: OTHER_DECK, active: true },
        ]),
      async (r) => sorted(await r.deckActivations()),
    ]);
    expect(got.memory).toEqual(got.sql);
    expect(got.raw.sql[2]).toEqual(
      sorted([
        { deckId: DECK, active: false },
        { deckId: OTHER_DECK, active: true },
      ]),
    );
  });

  it('saves none of them when the database refuses one', async () => {
    const { sql } = await pair();
    await sql.setDeckActivations([{ deckId: DECK, active: true }]);
    await expect(
      sql.setDeckActivations([
        { deckId: DECK, active: false },
        { deckId: 'not a deck', active: true },
      ]),
    ).rejects.toThrow(/^No se pudo guardar qué tienes activado/);
    expect(await sql.deckActivations()).toEqual([{ deckId: DECK, active: true }]);
  });
});

/** An assessment without a date, with every field: what the database fills in when one is missing, see below. */
const noDate = (deckId: string) => ({
  deckId,
  examDate: null,
  finalReviewDays: 3,
  examDateSetAt: null,
});

// The database keeps the default days of final review (3) and no date as null; the in-memory repository keeps the
// setting as it was given, and a test of the page reads it back so.
it.fails('an assessment saved without its date nor days is read back with the defaults', async () => {
  const { sql, memory } = await pair();
  const got = await onBoth(sql, memory, [
    (r) => r.saveAssessmentSetting({ deckId: DECK, newPerDay: null }),
    (r) => r.assessmentSettings(),
  ]);
  expect(got.memory).toEqual(got.sql);
});
