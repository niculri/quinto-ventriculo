// What the machine and the jobs' Lambda read from their environment: a missing value stops them at once.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { auroraPool } from '../adapters/postgres/pool';
import type { PoolSettings } from '../adapters/postgres/pool';

type Environment = Record<string, string | undefined>;

export function required(env: Environment, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`${name} is missing`);
  return value;
}

/** `folder` is the version's own, where the build leaves the certificate beside the code. */
export function poolFrom(
  env: Environment,
  folder: string,
  database: PoolSettings['database'],
  max: number,
) {
  return auroraPool({
    host: required(env, 'DB_HOST'),
    region: required(env, 'AWS_REGION'),
    ca: readFileSync(join(folder, 'rds-ca.pem'), 'utf8'),
    database,
    max,
  });
}
