// The tasks that run by themselves, one per message of the queue: EventBridge puts them there at their hour, and a task
// that fails is tried again by the queue.
import type { Database } from '../adapters/postgres/call';
import { SERVICE } from '../adapters/postgres/call';
import { postgresOpensReader, postgresUsageStore } from '../adapters/postgres/usageEvents';
import { computeCloudflareUsage } from '../services/usageCloudflare';

const DATABASE_TASKS = [
  'purge_deleted_accounts',
  'anonymize_old_reports',
  'refresh_card_quality',
  'purge_old_undo',
  'purge_old_events',
] as const;

type Task = (users: Database) => Promise<unknown>;

const inDatabase =
  (task: string): Task =>
  async (users) =>
    JSON.parse(await users.call(SERVICE, 'panel', 'run_task', { task })) as unknown;

/** «Uso»: the students' figures and the opens, so that the panel only reads them. */
async function usage(users: Database) {
  const [figures, opens] = await Promise.all([
    inDatabase('refresh_usage_snapshot')(users),
    computeCloudflareUsage({
      usageOpens: postgresOpensReader(users),
      workerRequests: null,
      now: Date.now,
    }),
  ]);
  if (opens.opens.status !== 'ok') throw new Error('the opens could not be read');
  await postgresUsageStore(users).put(opens);
  return figures;
}

const TASKS = new Map<string, Task>([
  ...DATABASE_TASKS.map((name) => [name, inDatabase(name)] as const),
  ['usage', usage],
]);

export interface QueueEvent {
  Records: { messageId: string; body: string }[];
}

export const jobsHandler = (users: Database) => async (event: QueueEvent) => {
  for (const { messageId, body } of event.Records) {
    const { job } = JSON.parse(body) as { job: string };
    const task = TASKS.get(job);
    if (!task) throw new Error(`no such task: ${job}`);
    const started = Date.now();
    const result = await task(users);
    console.log(JSON.stringify({ job, message: messageId, ms: Date.now() - started, result }));
  }
};
