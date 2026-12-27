// The API's processes on its machine: one for each processor, since Node uses only one, all on the same port. The first
// process answers nobody: it shares out the connections and puts another in the place of one that falls.
import type { Cluster } from 'node:cluster';

/** What a process that fell waits before it starts again, so that one that cannot start does not fill the machine. */
const RESTART_MS = 2000;

export function keepProcesses(
  cluster: Pick<Cluster, 'fork' | 'on'>,
  count: number,
  exit: () => void,
) {
  const running = new Set<ReturnType<Cluster['fork']>>();
  let stopping = false;
  const add = () => {
    if (!stopping) running.add(cluster.fork());
  };
  cluster.on('exit', (worker, code, signal) => {
    running.delete(worker);
    if (!stopping) {
      console.error(`a process ended (${signal || String(code)})`);
      setTimeout(add, RESTART_MS);
    } else if (!running.size) exit();
  });
  for (let i = 0; i < count; i++) add();
  return () => {
    stopping = true;
    if (!running.size) exit();
    for (const worker of running) worker.process.kill('SIGTERM');
  };
}
