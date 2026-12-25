// The connections to Aurora: a few per database, opened with AWS's token of 15 minutes instead of a password.
import { Signer } from '@aws-sdk/rds-signer';
import pg from 'pg';

const API_USER = 'qv_api';
const PORT = 5432;

export interface PoolSettings {
  host: string;
  region: string;
  database: 'qv_content' | 'qv_users';
  /** Who signs Aurora's certificates in the region: Node does not bring them. */
  ca: string;
  max: number;
}

/** `password` is asked for each new connection: an open one outlives its token. */
export function auroraPool(op: PoolSettings): pg.Pool {
  const signer = new Signer({
    hostname: op.host,
    port: PORT,
    username: API_USER,
    region: op.region,
  });
  const pool = new pg.Pool({
    host: op.host,
    port: PORT,
    database: op.database,
    user: API_USER,
    password: () => signer.getAuthToken(),
    ssl: { ca: op.ca },
    max: op.max,
    idleTimeoutMillis: 5 * 60_000,
    // An Aurora that sleeps takes some 15 s to wake up.
    connectionTimeoutMillis: 30_000,
  });
  // A connection that breaks while nobody uses it leaves the pool; without this it would end the process.
  pool.on('error', (e) => {
    console.error('database connection:', e.message);
  });
  return pool;
}
