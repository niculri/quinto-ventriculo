// server.mjs of the API's machine (infra of the private repository bundles it).
import cluster from 'node:cluster';
import { availableParallelism } from 'node:os';
import { start } from '../src/node/main';
import { keepProcesses } from '../src/node/processes';

// AWS's SDK looks for a folder of its user's, and the machine's service has none.
process.env.HOME ??= import.meta.dirname;

const exit = () => process.exit(0);
const stop = cluster.isPrimary
  ? keepProcesses(cluster, availableParallelism(), exit)
  : start(process.env, import.meta.dirname, exit).stop;
process.on('SIGTERM', stop);
