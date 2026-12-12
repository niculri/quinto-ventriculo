// The usage events kept in the browser, for the demo: the last ones, never sent anywhere.
import { settle } from '../../../../shared/lib/settle';
import { storageKeys } from '../../../../shared/lib/storage';
import type { ActivityRepository } from './port';
import type { ActivityEvent } from '@qv/schema/user';

const KEPT = 500;

export function localActivityRepository(
  options: { storage?: Storage | null } = {},
): ActivityRepository & {
  events: () => ActivityEvent[];
} {
  const storage = options.storage ?? null;
  let memory: ActivityEvent[] = [];
  const read = (): ActivityEvent[] => {
    try {
      const saved = storage?.getItem(storageKeys.demo.activity);
      return saved ? (JSON.parse(saved) as ActivityEvent[]) : memory;
    } catch {
      return memory;
    }
  };
  return {
    events: read,
    record: (events) =>
      settle(() => {
        memory = [...read(), ...events].slice(-KEPT);
        try {
          storage?.setItem(storageKeys.demo.activity, JSON.stringify(memory));
        } catch {
          // blocked storage: it stays in memory
        }
        return events.length;
      }),
  };
}
