// The API's processes, with a cluster that only writes down what it is asked.
import { EventEmitter } from 'node:events';
import type { Cluster } from 'node:cluster';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepProcesses } from '../processes';

function fakeCluster() {
  const events = new EventEmitter();
  const workers: { process: { kill: ReturnType<typeof vi.fn> } }[] = [];
  const cluster = {
    on: events.on.bind(events),
    fork() {
      const worker = { process: { kill: vi.fn() } };
      workers.push(worker);
      return worker;
    },
  };
  const end = (index: number, code: number | null, signal: string | null) =>
    events.emit('exit', workers[index], code, signal);
  return { cluster: cluster as unknown as Pick<Cluster, 'fork' | 'on'>, workers, end };
}

describe('keepProcesses', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts one for each processor and puts another in the place of one that falls', () => {
    const { cluster, workers, end } = fakeCluster();
    const exit = vi.fn();
    keepProcesses(cluster, 2, exit);
    expect(workers).toHaveLength(2);

    end(0, 1, null);
    expect(console.error).toHaveBeenLastCalledWith('a process ended (1)');
    expect(workers).toHaveLength(2);
    vi.advanceTimersByTime(2000);
    expect(workers).toHaveLength(3);

    end(1, null, 'SIGKILL');
    expect(console.error).toHaveBeenLastCalledWith('a process ended (SIGKILL)');
    expect(exit).not.toHaveBeenCalled();
  });

  it('ends when the last one has finished, without starting any other', () => {
    const { cluster, workers, end } = fakeCluster();
    const exit = vi.fn();
    const stop = keepProcesses(cluster, 3, exit);
    end(0, 1, null);
    stop();
    vi.advanceTimersByTime(2000);
    expect(workers).toHaveLength(3);
    expect(workers[0]!.process.kill).not.toHaveBeenCalled();
    expect(workers[1]!.process.kill).toHaveBeenCalledWith('SIGTERM');

    end(1, 0, null);
    expect(exit).not.toHaveBeenCalled();
    end(2, 0, null);
    expect(exit).toHaveBeenCalledOnce();
  });

  it('ends at once when none is running', () => {
    const { cluster, end } = fakeCluster();
    const exit = vi.fn();
    const stop = keepProcesses(cluster, 1, exit);
    end(0, 1, null);
    stop();
    expect(exit).toHaveBeenCalledOnce();
  });
});
