// Starts one of the API's processes on its machine. ../../aws/server.ts calls it.
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { S3Client } from '@aws-sdk/client-s3';
import { cloudWatchServers } from '../adapters/aws/cloudWatch';
import { awsApi } from './api';
import { poolFrom, required } from './environment';
import { apiServer, stopOn, versionOf } from './server';

/** Of each process to each database. One takes some 10 MB of a server of 2 GB, and its two processors need no more. */
const CONNECTIONS = 4;

/** How often the opens and the errors are written. */
const FLUSH_MS = 5000;

export function start(env: NodeJS.ProcessEnv, folder: string, exit: () => void) {
  const version = versionOf(folder);
  const region = required(env, 'AWS_REGION');
  const { app, flush } = awsApi({
    content: poolFrom(env, folder, 'qv_content', CONNECTIONS),
    users: poolFrom(env, folder, 'qv_users', CONNECTIONS),
    s3: new S3Client({ region }),
    mediaBucket: required(env, 'MEDIA_BUCKET'),
    mediaSecret: required(env, 'MEDIA_SECRET'),
    origin: required(env, 'SITE_ORIGIN'),
    version,
    sessionSecret: required(env, 'SESSION_SECRET'),
    googleClientId: required(env, 'GOOGLE_CLIENT_ID'),
    ...(env.METRICS
      ? {
          serverMetrics: cloudWatchServers({
            near: new CloudWatchClient({ region }),
            global: new CloudWatchClient({ region: 'us-east-1' }),
            namespace: env.METRICS,
            instance: required(env, 'INSTANCE_ID'),
            distribution: required(env, 'DISTRIBUTION_ID'),
            databaseHost: required(env, 'DB_HOST'),
          }),
        }
      : {}),
    ...(env.IMPORT_KEY ? { importKey: env.IMPORT_KEY } : {}),
  });
  const server = apiServer(
    (request, bindings, context) => app.fetch(request, bindings, context),
    version,
  );
  const port = Number(required(env, 'PORT'));
  server.listen(port, '127.0.0.1', () => {
    console.log(`started ${version} on ${String(port)}`);
  });
  const timer = setInterval(() => void flush(), FLUSH_MS);
  const stop = stopOn(
    server,
    () => flush(true),
    () => {
      clearInterval(timer);
      exit();
    },
  );
  return { server, stop };
}
