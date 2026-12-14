// `npm run release:check`: the review list of «Publicaciones», built here from the same sources (the
// draft in the content database, the students' progress, the image store), without writing or publishing anything.
import { announcementDraft, buildReview, processPhrases, progressGuids } from '@qv/release-review';
import type { Check, ReviewList } from '@qv/release-review';
import { CONTENT_SCHEMA_VERSION, ReleaseCheckInputs, ReleaseOverview } from '@qv/schema';

/** What the check reads from outside, injected so every answer can be tested. */
export interface ReleaseCheckEnvironment {
  /** The one line a script printed on the content database; it rolls back what it did. */
  content(script: string): Promise<string>;
  /** The same on the users' database, in a read-only transaction. */
  users(script: string): Promise<string>;
  /** The keys the image store does not have. */
  missingImages(keys: readonly string[]): Promise<string[]>;
  /** In Santiago, YYYY-MM-DD. */
  today: string;
  log(line: string): void;
}

/** The functions that create their working tables do so in this transaction, which never commits. */
export const CONTENT_SCRIPT = `begin;
select json_build_object(
  'summary', public.release_summary(),
  'browseIndexes', public.release_browse_index_changes(),
  'plates', public.release_plate_changes(),
  'curriculum', public.release_curriculum_changes(),
  'inputs', public.release_check_inputs(),
  'announcement', public.release_announcement()
)::text;
rollback;`;

/** At most what studied_notes() takes in one call. */
const NOTES_PER_CALL = 1000;

const sqlText = (value: string) => `'${value.replaceAll("'", "''")}'`;

export function usersScript(guids: readonly string[]): string {
  const calls: string[] = [];
  for (let i = 0; i < guids.length; i += NOTES_PER_CALL) {
    const list = sqlText(JSON.stringify(guids.slice(i, i + NOTES_PER_CALL)));
    calls.push(
      `select s.note_guid from public.studied_notes(array(select jsonb_array_elements_text(${list}::jsonb))) s`,
    );
  }
  return `begin read only;
select coalesce(json_agg(n.note_guid order by n.note_guid), '[]')::text from (${calls.join(' union all ')}) n;
commit;`;
}

const objectOf = (text: string): Record<string, unknown> => {
  const value: unknown = JSON.parse(text);
  return typeof value === 'object' && value !== null ? { ...value } : {};
};

async function readDraft(env: ReleaseCheckEnvironment) {
  const answer = objectOf(await env.content(CONTENT_SCRIPT));
  const overview = ReleaseOverview.parse({
    supportedSchemaVersion: CONTENT_SCHEMA_VERSION,
    summary: answer.summary,
    browseIndexes: answer.browseIndexes ?? undefined,
    plates: answer.plates ?? undefined,
    curriculum: answer.curriculum ?? undefined,
    suggestedAnnouncement: answer.announcement ?? undefined,
  });
  return { overview, inputs: ReleaseCheckInputs.parse(answer.inputs) };
}

function guidList(text: string): string[] {
  const value: unknown = JSON.parse(text);
  if (!Array.isArray(value) || !value.every((g) => typeof g === 'string')) {
    throw new Error('la base de usuarios no dio una lista de notas');
  }
  return value;
}

type Reading<T> = { value: T; why: null } | { value: null; why: string };

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function readStudied(
  env: ReleaseCheckEnvironment,
  guids: readonly string[],
): Promise<Reading<string[]>> {
  if (!guids.length) return { value: [], why: null };
  try {
    return { value: guidList(await env.users(usersScript(guids))), why: null };
  } catch (e) {
    const said = reason(e);
    return {
      value: null,
      why: /studied_notes.*does not exist/.test(said)
        ? 'La base de usuarios no tiene studied_notes(): falta aplicarle la migración ' +
          '20261212000400_studied_notes.sql. Sin ella no se sabe si alguien estudió esas notas.'
        : `No pude leer el avance de los alumnos en la base de usuarios: ${said}`,
    };
  }
}

async function readMissing(
  env: ReleaseCheckEnvironment,
  keys: readonly string[],
): Promise<Reading<string[]>> {
  if (!keys.length) return { value: [], why: null };
  try {
    return { value: await env.missingImages(keys), why: null };
  } catch (e) {
    return { value: null, why: `No pude revisar el almacén de imágenes: ${reason(e)}` };
  }
}

function checkLines(checks: readonly Check[], heading: string): string[] {
  if (!checks.length) return [];
  return [
    '',
    heading,
    ...checks.flatMap((c) => [
      `  ${c.title} (${String(c.items.length)})`,
      ...c.items.map((i) => `    - ${i.text}`),
    ]),
  ];
}

/** The lines it prints: what blocks, what could not be checked and the warnings, as the panel says them. */
function reviewLines(review: ReviewList, unchecked: readonly string[], read: string): string[] {
  if (review.empty) return ['El borrador no trae cambios: no hay nada que publicar.'];
  const blocks = review.checks.filter((c) => c.severity === 'block' && !c.pending);
  const pending = review.checks.filter((c) => c.pending);
  const warns = review.checks.filter((c) => c.severity === 'warn' && !c.pending);
  const failing = (list: Check[]) => list.filter((c) => c.items.length);
  const verdict =
    review.blocking === 1
      ? 'Hay 1 regla que impide publicar.'
      : review.blocking
        ? `Hay ${String(review.blocking)} reglas que impiden publicar.`
        : review.pending
          ? 'Nada impide publicar de lo que se pudo revisar, pero faltó revisar algo.'
          : 'Nada impide publicar. Las marcas a mano se revisan en el panel.';
  return [
    'Lista de revisión del borrador',
    read,
    ...checkLines(failing(blocks), 'Impiden publicar:'),
    ...checkLines(pending, 'Sin revisar (cuentan como que impiden publicar):'),
    ...unchecked.map((why) => `  ${why}`),
    ...checkLines(failing(warns), 'Avisos:'),
    '',
    verdict,
  ];
}

/** The announcement the importer saved, when «Publicaciones» will propose it: only with assessments to announce. */
function announcementLines(overview: ReleaseOverview): string[] {
  const a = overview.suggestedAnnouncement;
  if (!a || !announcementDraft(overview.summary, a).items.length) return [];
  return [
    '',
    'Aviso guardado con el borrador (Publicaciones lo propone al publicar):',
    `  ${a.title}`,
    ...(a.body ? a.body.split('\n').map((line) => `    ${line}`) : []),
  ];
}

/** 0 when nothing blocks; 1 when something blocks or could not be checked. */
export async function releaseCheck(env: ReleaseCheckEnvironment): Promise<number> {
  const { overview, inputs } = await readDraft(env);
  const guids = progressGuids(overview.summary);
  const studied = await readStudied(env, guids);
  const missing = await readMissing(env, inputs.media);
  const review = buildReview({
    summary: overview.summary,
    browseIndexes: overview.browseIndexes,
    plates: overview.plates,
    curriculum: overview.curriculum,
    supportedSchemaVersion: overview.supportedSchemaVersion,
    missingImages: missing.value,
    phrases: processPhrases(inputs.texts),
    studiedNotes: studied.value,
    today: env.today,
  });
  const unchecked = [studied.why, missing.why].filter((w): w is string => w !== null);
  const read = `(${String(inputs.media.length)} imágenes, ${String(inputs.texts.length)} textos nuevos y ${String(guids.length)} notas que cambian)`;
  const lines = [...reviewLines(review, unchecked, read)];
  if (!review.empty) lines.push(...announcementLines(overview));
  lines.forEach((line) => env.log(line));
  return review.blocking || review.pending ? 1 : 0;
}
