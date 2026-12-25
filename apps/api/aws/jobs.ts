// The Lambda of the scheduled tasks (infra of the private repository bundles it).
import { databaseOf } from '../src/adapters/postgres/call';
import { poolFrom } from '../src/node/environment';
import { jobsHandler } from '../src/node/jobs';

const database = (name: 'qv_users' | 'qv_content') =>
  databaseOf(poolFrom(process.env, import.meta.dirname, name, 2));

export const jobs = jobsHandler({ users: database('qv_users'), content: database('qv_content') });
