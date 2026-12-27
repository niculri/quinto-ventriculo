// The tasks that run by themselves, one per message of the queue: EventBridge puts them there at their hour, and a task
// that fails is tried again by the queue.
import type { Database } from '../adapters/postgres/call';
import { SERVICE } from '../adapters/postgres/call';
import {
  postgresDailyFigures,
  postgresOpensReader,
  postgresUsageStore,
} from '../adapters/postgres/usageEvents';
import { computeCloudflareUsage } from '../services/usageCloudflare';

const DATABASE_TASKS = [
  'purge_deleted_accounts',
  'anonymize_old_reports',
  'refresh_card_quality',
  'purge_old_undo',
  'purge_old_events',
] as const;

interface Databases {
  users: Database;
  content: Database;
}
type Task = (databases: Databases) => Promise<unknown>;

const inDatabase =
  (task: string): Task =>
  async ({ users }) =>
    JSON.parse(await users.call(SERVICE, 'panel', 'run_task', { task })) as unknown;

/** «Uso»: the students' figures and the opens, so that the panel only reads them. */
async function usage({ users, content }: Databases) {
  const [figures, opens] = await Promise.all([
    inDatabase('refresh_usage_snapshot')({ users, content }),
    computeCloudflareUsage({
      usageOpens: postgresOpensReader(users),
      dailyFigures: postgresDailyFigures(users),
      now: Date.now,
    }),
  ]);
  if (opens.opens.status !== 'ok' || !opens.daily) throw new Error('the opens could not be read');
  await postgresUsageStore(users).put(opens);
  return figures;
}

/** «Publicaciones»: the draft compared with what is published, kept by the database until either of them changes. */
async function release({ content }: Databases) {
  const took: Record<string, number> = {};
  for (const reading of ['summary', 'plates', 'inputs']) {
    const started = Date.now();
    await content.call(SERVICE, 'public', 'release_reading', { reading });
    took[reading] = Date.now() - started;
  }
  return took;
}

const TASKS = new Map<string, Task>([
  ...DATABASE_TASKS.map((name) => [name, inDatabase(name)] as const),
  ['usage', usage],
  ['release', release],
]);

export interface QueueEvent {
  Records: { messageId: string; body: string }[];
}

export const jobsHandler = (databases: Databases) => async (event: QueueEvent) => {
  for (const { messageId, body } of event.Records) {
    const { job } = JSON.parse(body) as { job: string };
    const task = TASKS.get(job);
    if (!task) throw new Error(`no such task: ${job}`);
    const started = Date.now();
    const result = await task(databases);
    console.log(JSON.stringify({ job, message: messageId, ms: Date.now() - started, result }));
  }
};
