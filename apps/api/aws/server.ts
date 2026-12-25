// server.mjs of the API's machine (infra of the private repository bundles it).
import { start } from '../src/node/main';

// AWS's SDK looks for a folder of its user's, and the machine's service has none.
process.env.HOME ??= import.meta.dirname;

const { stop } = start(process.env, import.meta.dirname, () => process.exit(0));
process.on('SIGTERM', stop);
