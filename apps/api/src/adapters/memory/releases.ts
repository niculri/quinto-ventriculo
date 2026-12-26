// The release panel without a database (demo and e2e): the `release_*` answers saved in `<folder>/release/`, with
// marks, publishing and undoing kept in memory. Nothing is written in the folder.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ReleaseText } from '@qv/schema';
import type { ReleaseMark, ReleaseRecord, ReleaseTask } from '@qv/schema';
import { NO_CURRICULUM_CHANGE, NO_PLATE_CHANGES, ReleasePlates } from '@qv/schema/release';
import type { PublishInput, ReleaseRepository, TaskKind } from '../../ports/releases';
import { atlasRows, discardStep, startTask, stepTask } from './releaseTask';
import { resolved } from './resolved';

type Summary = Record<string, unknown>;

interface ReleaseFiles {
  summary: Summary;
  items: Record<string, { guid?: string; id?: string; key?: string }[]>;
  texts: ReleaseText[];
  browseIndexes: unknown[];
  plates: unknown;
  curriculum: unknown;
  media: string[];
  announcement: unknown;
}

const NO_SUMMARY: Summary = {
  fingerprint: '0'.repeat(32),
  schemaVersion: null,
  unpublished: [],
  marks: [],
  catalog: [],
  noteTypes: [],
  presets: [],
  decks: [],
  assessments: [],
  findings: [],
};

const PUBLISHED_FINGERPRINT = 'f'.repeat(32);
const PAGE = 200;

async function readFiles(folder: string): Promise<ReleaseFiles> {
  const read = async <T>(name: string, fallback: T): Promise<T> => {
    try {
      return JSON.parse(await readFile(join(folder, 'release', name), 'utf8')) as T;
    } catch {
      return fallback;
    }
  };
  return {
    summary: await read<Summary>('summary.json', NO_SUMMARY),
    items: await read<ReleaseFiles['items']>('items.json', {}),
    texts: ReleaseText.array().parse(await read<unknown>('texts.json', [])),
    browseIndexes: await read<unknown[]>('browse-indexes.json', []),
    plates: await read<unknown>('plates.json', NO_PLATE_CHANGES),
    curriculum: await read<unknown>('curriculum.json', NO_CURRICULUM_CHANGE),
    media: await read<string[]>('media.json', []),
    announcement: await read<unknown>('announcement.json', null),
  };
}

const pageOf = <T>(list: T[], key: (x: T) => string, after: string | null, size: number) => {
  const rest = list.filter((x) => after === null || key(x) > after);
  const items = rest.slice(0, size);
  return { items, next: rest.length > size ? key(items.at(-1)!) : null };
};

/** `items.json` is `{ "<assessment>|<kind>": [items] }`; `db/tests/__tests__/release.integration.test.ts` writes the e2e folder's files. */
export async function folderReleaseRepository(folder: string): Promise<ReleaseRepository> {
  return releaseStore(await readFiles(folder));
}

interface ReleaseState {
  published: boolean;
  marks: ReleaseMark[];
  log: ReleaseRecord[];
  task: ReleaseTask | null;
  /** The publication the task is for, until its finish. */
  starting: ReleaseRecord | null;
  /** The atlas rows each publication moved. */
  atlas: Map<number, ReleaseTask['tables']>;
}

const refused = (reason: string) => ({ ok: false as const, reason, detail: null });

/** What the panel is told is the draft's fingerprint, or the published one once the draft went out. */
const fingerprintOf = (files: ReleaseFiles, state: ReleaseState) =>
  state.published ? PUBLISHED_FINGERPRINT : String(files.summary.fingerprint);

function setMark(
  files: ReleaseFiles,
  state: ReleaseState,
  fp: string,
  mark: ReleaseMark['mark'],
  checked: boolean,
  by: string,
) {
  if (fp !== fingerprintOf(files, state)) return 'stale';
  state.marks = state.marks.filter((m) => m.mark !== mark);
  if (checked) {
    state.marks = [
      ...state.marks,
      { mark, checkedBy: by, checkedAt: new Date().toISOString() },
    ].sort((a, b) => a.mark.localeCompare(b.mark));
  }
  return state.marks;
}

function publish(files: ReleaseFiles, state: ReleaseState, input: PublishInput) {
  if (state.task) return refused('busy');
  if (input.fingerprint !== fingerprintOf(files, state)) return refused('fingerprint');
  if (state.published) return refused('empty');
  if (files.summary.schemaVersion !== input.schemaVersion) return refused('schema_version');
  const wanted = new Set(['phone', 'answers', ...input.marks]);
  if ([...wanted].some((m) => !state.marks.some((x) => x.mark === m))) return refused('marks');
  if (input.checks.blocking !== 0 || !input.checks.ready) return refused('blocked');
  const record: ReleaseRecord = {
    id: state.log.length + 1,
    status: 'published',
    title: input.title,
    schemaVersion: input.schemaVersion,
    publishedAt: '',
    publishedBy: input.by,
    revertedAt: null,
    revertedBy: null,
    changes: {},
    canRevert: true,
  };
  const rows = atlasRows(ReleasePlates.safeParse(files.plates).data ?? NO_PLATE_CHANGES);
  state.starting = record;
  state.atlas.set(record.id, rows);
  state.task = startTask('publish', record, rows, input.by);
  return { ok: true as const, result: { id: record.id, title: record.title, task: state.task } };
}

/** The task of release `id` of that kind, or why there is none to go on with. */
function taskOf(state: ReleaseState, kind: TaskKind, id: number) {
  const task = state.task;
  if (task?.kind !== kind || task.releaseId !== id) return refused('no_task');
  return { ok: true as const, result: task };
}

function step(state: ReleaseState, kind: TaskKind, id: number) {
  const r = taskOf(state, kind, id);
  if (!r.ok) return r;
  if (r.result.undoing) return refused('discarding');
  state.task = stepTask(r.result);
  return { ok: true as const, result: state.task };
}

function discard(state: ReleaseState, kind: TaskKind, id: number) {
  const r = taskOf(state, kind, id);
  if (!r.ok) return r;
  const now = discardStep(r.result);
  state.task = now.stage === 'discarded' ? null : now;
  if (!state.task && kind === 'publish') state.starting = null;
  return { ok: true as const, result: now };
}

function ready(state: ReleaseState, kind: TaskKind, id: number) {
  const r = taskOf(state, kind, id);
  if (!r.ok) return r;
  if (r.result.undoing) return refused('discarding');
  if (r.result.stage !== 'finish') return refused('pending');
  state.task = null;
  return r;
}

function publishFinish(state: ReleaseState, id: number) {
  const r = ready(state, 'publish', id);
  if (!r.ok) return r;
  const record = { ...state.starting!, publishedAt: new Date().toISOString() };
  for (const x of state.log) x.canRevert = false;
  state.log.unshift(record);
  state.starting = null;
  state.published = true;
  state.marks = [];
  return {
    ok: true as const,
    result: { id, title: record.title, publishedAt: record.publishedAt, changes: {} },
  };
}

function reverted(state: ReleaseState, id: number, by: string) {
  const last = state.log[0]!;
  last.status = 'reverted';
  last.revertedAt = new Date().toISOString();
  last.revertedBy = by;
  last.canRevert = false;
  state.published = false;
  state.marks = [];
  return { ok: true as const, result: { id, revertedAt: last.revertedAt, changes: {} } };
}

function revert(state: ReleaseState, id: number, by: string) {
  if (state.task) return refused('busy');
  const last = state.log[0];
  if (last?.id !== id) return refused('not_last');
  if (last.status !== 'published') return refused('reverted');
  // (every publication in the record went through publish(), which noted its rows)
  const rows = state.atlas.get(id)!;
  if (rows.length === 0) return reverted(state, id, by);
  state.task = startTask('revert', last, rows, by);
  return { ok: true as const, result: { id, task: state.task } };
}

function revertFinish(state: ReleaseState, id: number, by: string) {
  const r = ready(state, 'revert', id);
  return r.ok ? reverted(state, id, by) : r;
}

function releaseStore(files: ReleaseFiles) {
  const { summary, items, texts, browseIndexes, plates, curriculum, media, announcement } = files;
  const empty = {
    ...summary,
    fingerprint: PUBLISHED_FINGERPRINT,
    unpublished: [],
    catalog: [],
    noteTypes: [],
    presets: [],
    decks: [],
    assessments: [],
    findings: [],
  };
  const state: ReleaseState = {
    published: false,
    marks: [],
    log: [],
    task: null,
    starting: null,
    atlas: new Map(),
  };

  return {
    summaryJson: () =>
      resolved(() =>
        JSON.stringify({ ...(state.published ? empty : summary), marks: state.marks }),
      ),
    browseIndexesJson: () => resolved(() => JSON.stringify(state.published ? [] : browseIndexes)),
    platesJson: () => resolved(() => JSON.stringify(state.published ? NO_PLATE_CHANGES : plates)),
    curriculumJson: () =>
      resolved(() => JSON.stringify(state.published ? NO_CURRICULUM_CHANGE : curriculum)),
    itemsJson: (assessment, kind, after) =>
      resolved(() => {
        const list = state.published ? [] : (items[`${assessment}|${kind}`] ?? []);
        return JSON.stringify(pageOf(list, (x) => x.guid ?? x.key ?? x.id ?? '', after, PAGE));
      }),
    checkInputs: () =>
      resolved(() => (state.published ? { texts: [], media: [] } : { texts, media })),
    setMark: (fp, mark, checked, by) =>
      resolved(() => setMark(files, state, fp, mark, checked, by)),
    taskJson: () => resolved(() => JSON.stringify(state.task)),
    announcementJson: () => resolved(() => JSON.stringify(state.published ? null : announcement)),
    publish: (input) => resolved(() => publish(files, state, input)),
    revert: (id, by) => resolved(() => revert(state, id, by)),
    step: (kind, id) => resolved(() => step(state, kind, id)),
    discard: (kind, id) => resolved(() => discard(state, kind, id)),
    publishFinish: (id) => resolved(() => publishFinish(state, id)),
    revertFinish: (id, by) => resolved(() => revertFinish(state, id, by)),
    log: () =>
      resolved(() => ({
        releases: state.log.map((r) => ({ ...r, canRevert: r.canRevert && !state.task })),
      })),
  } satisfies ReleaseRepository;
}
