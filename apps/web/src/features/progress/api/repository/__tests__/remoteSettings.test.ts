// Tests the study adapter's settings: what each read and write says when the database refuses it, which request each
// choice makes and what an option never chosen reads as.
import { describe, expect, it } from 'vitest';
import { remoteStudyRepository } from '../';
import type { StudyRepository } from '../';
import { answeredClient, refusal } from '../../../../../test/studentData';
import type { DataAnswer, DataRequest } from '../../../../../test/studentData';

function repo(answer: (request: DataRequest) => DataAnswer | undefined = () => undefined) {
  const { client, requests } = answeredClient(answer);
  return { study: remoteStudyRepository(client), requests };
}

const REFUSED: [string, (s: StudyRepository) => Promise<unknown>][] = [
  ['leer tus preferencias', (s) => s.preferences()],
  ['guardar tus preferencias', (s) => s.savePreferences({ fourButtons: true })],
  ['leer tus opciones', (s) => s.presets()],
  ['guardar las opciones', (s) => s.savePreset({ name: 'Mía', replaces: null, config: {} })],
  ['eliminar la configuración', (s) => s.deletePreset('p1')],
  ['leer las opciones de tus mazos', (s) => s.deckSettings()],
  ['cambiar la configuración del mazo', (s) => s.setDeckPreset('d1', null)],
  ['leer qué tienes activado', (s) => s.deckActivations()],
  ['guardar qué tienes activado', (s) => s.setDeckActivations([{ deckId: 'd1', active: true }])],
  ['leer las opciones de tus certámenes', (s) => s.assessmentSettings()],
  [
    'guardar las opciones del certamen',
    (s) => s.saveAssessmentSetting({ deckId: 'd1', newPerDay: 20 }),
  ],
];

describe('a refused settings call', () => {
  it.each(REFUSED)('«No se pudo %s» with the database’s message', async (what, call) => {
    const { study } = repo(() => refusal('42501', 'permission denied'));
    await expect(call(study)).rejects.toThrow(`No se pudo ${what}: permission denied`);
  });
});

describe('the preferences', () => {
  it('none without a row', async () => {
    expect(await repo(() => ({ body: [] })).study.preferences()).toBeNull();
  });

  it('the patch goes to the database, which answers with what is saved', async () => {
    const saved = { fourButtons: true, dismissed: ['tip-b'] };
    const { study, requests } = repo(() => ({ body: saved }));
    const patch = { fourButtons: true, dismissed: { add: ['tip-b'], remove: [] } };
    expect(await study.savePreferences(patch)).toEqual(saved);
    expect(requests.map((r) => [r.name, r.args])).toEqual([
      ['save_study_preferences', { p: patch }],
    ]);
  });
});

describe('the deck’s preset', () => {
  it('no choice deletes the row; a preset of the student’s or of the author’s fills only its column', async () => {
    const { study, requests } = repo();
    await study.setDeckPreset('d1', null);
    await study.setDeckPreset('d1', { presetId: 'p1' });
    await study.setDeckPreset('d1', { authorPreset: 'a1' });
    expect(requests.map((r) => [r.name, r.args])).toEqual([
      ['delete_deck_setting', { deck_id: 'd1' }],
      ['save_deck_setting', { deck_id: 'd1', preset_id: 'p1', author_preset: null }],
      ['save_deck_setting', { deck_id: 'd1', preset_id: null, author_preset: 'a1' }],
    ]);
  });

  it('a preset is saved with its id when it has one, to change it in place', async () => {
    const row = {
      id: 'p1',
      name: 'Mía',
      replaces: null,
      config: { newPerDay: 5 },
      updated_at: '2026-11-09T12:00:00+00:00',
    };
    const { study, requests } = repo(() => ({ body: [row] }));
    const saved = await study.savePreset({ id: 'p1', name: 'Mía', replaces: null, config: {} });
    await study.savePreset({ name: 'Otra', replaces: 'p1', config: {} });
    expect(requests.map((r) => r.args)).toEqual([
      { id: 'p1', name: 'Mía', replaces: null, config: {} },
      { name: 'Otra', replaces: 'p1', config: {} },
    ]);
    expect(saved).toEqual({
      id: 'p1',
      name: 'Mía',
      replaces: null,
      config: { newPerDay: 5 },
      updatedAt: '2026-11-09T12:00:00+00:00',
    });
  });

  it('a preset that no longer exists is said, not taken as saved', async () => {
    const { study } = repo(() => ({ body: [] }));
    await expect(
      study.savePreset({ id: 'p1', name: 'Mía', replaces: null, config: {} }),
    ).rejects.toThrow('No se pudo guardar las opciones: esa configuración ya no existe.');
  });
});

describe('an assessment’s options', () => {
  const row = {
    deck_id: 'd1',
    new_per_day: 20,
    exam_date: null,
    final_review_days: 3,
    exam_date_set_at: null,
    priorities: null,
    regions: null,
    sources: null,
  };

  it('reads the moment the date was set as ISO, and none as null', async () => {
    const dated = {
      ...row,
      exam_date: '2026-12-01',
      exam_date_set_at: '2026-11-09T12:00:00+00:00',
    };
    const { study } = repo(() => ({ body: [dated, { ...row, deck_id: 'd2' }] }));
    expect((await study.assessmentSettings()).map((s) => s.examDateSetAt)).toEqual([
      '2026-11-09T12:00:00.000Z',
      null,
    ]);
  });

  it('a list never chosen is not read, so the default follows the content', async () => {
    const chosen = { ...row, priorities: [1, 3], regions: ['brazo'], sources: ['Libro'] };
    const { study } = repo(() => ({ body: [chosen, { ...row, deck_id: 'd2' }] }));
    const [first, second] = await study.assessmentSettings();
    expect(first).toMatchObject({ priorities: [1, 3], regions: ['brazo'], sources: ['Libro'] });
    for (const key of ['priorities', 'regions', 'sources']) {
      expect(second).not.toHaveProperty(key);
    }
  });

  it('saves no date and three review days by default, and a list only when chosen', async () => {
    const { study, requests } = repo();
    await study.saveAssessmentSetting({ deckId: 'd1', newPerDay: 15 });
    expect(requests[0]!.args).toEqual({
      deck_id: 'd1',
      new_per_day: 15,
      exam_date: null,
      final_review_days: 3,
      exam_date_set_at: null,
    });
    const lists = { priorities: [2 as const], regions: ['brazo'], sources: ['Libro'] };
    await study.saveAssessmentSetting({ deckId: 'd1', newPerDay: 15, ...lists });
    expect(requests[1]!.args).toMatchObject(lists);
  });
});
