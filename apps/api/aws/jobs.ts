// The Lambda of the scheduled tasks (infra of the private repository bundles it).
import { databaseOf } from '../src/adapters/postgres/call';
import { poolFrom } from '../src/node/environment';
import { jobsHandler } from '../src/node/jobs';

export const jobs = jobsHandler(
  databaseOf(poolFrom(process.env, import.meta.dirname, 'qv_users', 2)),
);
