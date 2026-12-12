// Gathers a student's usage events and sends them in batches: every so often, when there are enough for one, and when
// the page hides (with `keepalive`). It never waits on the screen nor tells it anything: a batch that fails is dropped.
import { ACTIVITY_LIMITS } from '@qv/schema/constants';
import type { Device } from '@qv/schema/constants';
import { ActivityEvent } from '@qv/schema/user';
import type { ActivityRepository } from './repository';

type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** An event as a page gives it: the moment and the device are the recorder's. */
export type ActivityInput = Without<ActivityEvent, 'at' | 'device'>;

/** What a span of time on a page does when the tab hides and shows again. */
export interface PageWatcher {
  hidden(): void;
  shown(): void;
}

/** What the recorder needs of the browser; the tests give their own. */
export interface ActivityEnvironment {
  now(): number;
  device(): Device;
  visible(): boolean;
  /** Calls back when the page hides or shows again; gives back how to stop. */
  watchPage(watcher: PageWatcher): () => void;
  every(ms: number, run: () => void): () => void;
}

const FLUSH_MS = 30_000;
/** Past this, the oldest events waiting are dropped (a connection that never comes back). */
const MAX_WAITING = 500;

export class ActivityRecorder {
  readonly #repository: ActivityRepository;
  readonly #env: ActivityEnvironment;
  #waiting: ActivityEvent[] = [];
  readonly #watchers = new Set<PageWatcher>();
  #stop: (() => void) | null = null;

  constructor(repository: ActivityRepository, env: ActivityEnvironment) {
    this.#repository = repository;
    this.#env = env;
  }

  get on(): boolean {
    return this.#stop !== null;
  }

  now(): number {
    return this.#env.now();
  }

  visible(): boolean {
    return this.#env.visible();
  }

  /** On: listens to the page and sends every 30 s. Off: sends what waits and keeps nothing more. */
  set(on: boolean): void {
    if (on === this.on) return;
    if (!on) {
      this.#stop?.();
      this.#stop = null;
      void this.flush(false);
      return;
    }
    const page = this.#env.watchPage({
      hidden: () => {
        for (const w of [...this.#watchers]) w.hidden();
        void this.flush(true);
      },
      shown: () => {
        for (const w of [...this.#watchers]) w.shown();
      },
    });
    const timer = this.#env.every(FLUSH_MS, () => void this.flush(false));
    this.#stop = () => {
      page();
      timer();
    };
  }

  push(input: ActivityInput): void {
    if (!this.on) return;
    const event = ActivityEvent.safeParse({
      ...input,
      at: new Date(this.#env.now()).toISOString(),
      device: this.#env.device(),
    });
    if (!event.success) return;
    this.#waiting.push(event.data);
    if (this.#waiting.length > MAX_WAITING)
      this.#waiting.splice(0, this.#waiting.length - MAX_WAITING);
    if (this.#waiting.length >= ACTIVITY_LIMITS.perCall) void this.flush(false);
  }

  /** A span of time on a page: it hears the tab hide before the batch leaves, so its part goes in it. */
  watch(watcher: PageWatcher): () => void {
    this.#watchers.add(watcher);
    return () => {
      this.#watchers.delete(watcher);
    };
  }

  /** Every batch leaves at once (with `keepalive`, before the page goes). */
  async flush(keepalive: boolean): Promise<void> {
    const batches: ActivityEvent[][] = [];
    while (this.#waiting.length) batches.push(this.#waiting.splice(0, ACTIVITY_LIMITS.perCall));
    await Promise.all(
      batches.map(async (events) => {
        try {
          await this.#repository.record(events, { keepalive });
        } catch {
          // dropped: usage figures never get in the way
        }
      }),
    );
  }
}
