// The study adapter's settings: preferences, presets, each deck's preset and activation, and each assessment's
// options.
import { STUDY_RPC } from '@qv/schema/user';
import type { StudentRowsResult } from '@qv/schema/user';
import { fromDatabase } from '../../../../shared/lib/json';
import type { AssessmentSetting, StudyPreferences } from './model';
import type { StudyRepository } from './port';
import { iso } from './remoteContext';
import type { StudyContext } from './remoteContext';

type PreferenceAndPresets = Pick<
  StudyRepository,
  'preferences' | 'savePreferences' | 'presets' | 'savePreset' | 'deletePreset'
>;

const presetOf = (r: StudentRowsResult<'read_presets'>[number]) => ({
  id: r.id,
  name: r.name,
  replaces: r.replaces,
  config: r.config,
  updatedAt: r.updated_at,
});

export function preferencesAndPresets(ctx: StudyContext): PreferenceAndPresets {
  // `ctx.fail`, not destructured: only a call through the typed property narrows the reply after it.
  const { client } = ctx;
  return {
    preferences: () => readPreferences(ctx),
    async savePreferences(patch) {
      const r = await client.call('save_study_preferences', { p: patch });
      if (r.error) ctx.fail('guardar tus preferencias', r);
      return fromDatabase(
        'save_study_preferences',
        STUDY_RPC.save_study_preferences.returns,
        r.data,
      );
    },
    async presets() {
      const r = await client.rows('read_presets', {});
      if (r.error) ctx.fail('leer tus opciones', r);
      return r.data.map(presetOf);
    },
    async savePreset({ id, name, replaces, config }) {
      const r = await client.rows('save_preset', { ...(id ? { id } : {}), name, replaces, config });
      if (r.error) ctx.fail('guardar las opciones', r);
      const saved = r.data[0];
      if (!saved)
        throw new Error('No se pudo guardar las opciones: esa configuración ya no existe.');
      return presetOf(saved);
    },
    async deletePreset(id) {
      const r = await client.rows('delete_preset', { id });
      if (r.error) ctx.fail('eliminar la configuración', r);
    },
  };
}

type DeckSettings = Pick<
  StudyRepository,
  | 'deckSettings'
  | 'setDeckPreset'
  | 'deckActivations'
  | 'setDeckActivations'
  | 'assessmentSettings'
  | 'saveAssessmentSetting'
>;

export function deckSettings(ctx: StudyContext): DeckSettings {
  const { client } = ctx;
  return {
    async deckSettings() {
      const reply = await client.rows('read_deck_settings', {});
      if (reply.error) ctx.fail('leer las opciones de tus mazos', reply);
      return reply.data.map((r) => ({
        deckId: r.deck_id,
        presetId: r.preset_id,
        authorPreset: r.author_preset,
      }));
    },
    async setDeckPreset(deckId, choice) {
      const r = choice
        ? await client.rows('save_deck_setting', {
            deck_id: deckId,
            preset_id: 'presetId' in choice ? choice.presetId : null,
            author_preset: 'authorPreset' in choice ? choice.authorPreset : null,
          })
        : await client.rows('delete_deck_setting', { deck_id: deckId });
      if (r.error) ctx.fail('cambiar la configuración del mazo', r);
    },
    async deckActivations() {
      const reply = await client.rows('read_deck_activations', {});
      if (reply.error) ctx.fail('leer qué tienes activado', reply);
      return reply.data.map((r) => ({ deckId: r.deck_id, active: r.active }));
    },
    async setDeckActivations(rows) {
      const decks = rows.map((r) => ({ deck_id: r.deckId, active: r.active }));
      const r = await client.rows('save_deck_activations', { decks });
      if (r.error) ctx.fail('guardar qué tienes activado', r);
    },
    assessmentSettings: () => readAssessmentSettings(ctx),
    saveAssessmentSetting: (setting) => saveAssessmentSetting(ctx, setting),
  };
}

async function readPreferences(ctx: StudyContext): Promise<StudyPreferences | null> {
  const reply = await ctx.client.rows('read_preferences', {});
  if (reply.error) ctx.fail('leer tus preferencias', reply);
  const r = reply.data[0];
  if (!r) return null;
  return {
    timeZone: r.time_zone,
    dayStartsAt: r.day_starts_at,
    learnAheadMinutes: r.learn_ahead_minutes,
    newCardsIgnoreReviewLimit: r.new_cards_ignore_review_limit,
    applyAllParentLimits: r.apply_all_parent_limits,
    fullAnki: r.full_anki,
    fourButtons: r.four_buttons,
    welcomeSeen: r.welcome_seen,
    semester: r.semester,
    showAnswerTimer: r.show_answer_timer,
    addedCourses: r.added_courses,
    removedCourses: r.removed_courses,
    completedCourses: r.completed_courses,
    takingCourses: r.taking_courses,
    dismissed: r.dismissed,
  };
}

async function readAssessmentSettings(ctx: StudyContext): Promise<AssessmentSetting[]> {
  const reply = await ctx.client.rows('read_assessment_settings', {});
  if (reply.error) ctx.fail('leer las opciones de tus certámenes', reply);
  return reply.data.map((r) => ({
    deckId: r.deck_id,
    newPerDay: r.new_per_day,
    examDate: r.exam_date,
    finalReviewDays: r.final_review_days,
    examDateSetAt: iso(r.exam_date_set_at),
    // A student who never chose has none.
    ...(r.priorities ? { priorities: r.priorities } : {}),
    ...(r.regions ? { regions: r.regions } : {}),
    ...(r.sources ? { sources: r.sources } : {}),
  }));
}

async function saveAssessmentSetting(ctx: StudyContext, setting: AssessmentSetting) {
  const r = await ctx.client.rows('save_assessment_setting', {
    deck_id: setting.deckId,
    new_per_day: setting.newPerDay,
    exam_date: setting.examDate ?? null,
    final_review_days: setting.finalReviewDays ?? 3,
    exam_date_set_at: setting.examDateSetAt ?? null,
    ...(setting.priorities ? { priorities: setting.priorities } : {}),
    ...(setting.regions ? { regions: setting.regions } : {}),
    ...(setting.sources ? { sources: setting.sources } : {}),
  });
  if (r.error) ctx.fail('guardar las opciones del certamen', r);
}
