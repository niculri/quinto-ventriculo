// A span of time on a page (reading a note, studying a deck), with the tab visible: a part goes to the recorder each
// time the tab hides and when the span ends, all of them with the same visit.
import { useEffect, useEffectEvent } from 'react';
import { useActivityRecorder } from '../api/context';
import type { ActivityInput } from '../api/ActivityRecorder';

const DAY_SECONDS = 86_400;

/** `id`: what the span is about; null ends it. `part`: the event of a part, or null when it is not worth keeping. */
export function useActivitySpan(
  id: string | null,
  part: (id: string, seconds: number, visit: string) => ActivityInput | null,
) {
  const recorder = useActivityRecorder();
  const send = useEffectEvent((of: string, seconds: number, visit: string) => {
    const event = part(of, seconds, visit);
    if (event) recorder?.push(event);
  });
  useEffect(() => {
    if (!recorder || !id) return;
    const visit = crypto.randomUUID();
    let since: number | null = recorder.visible() ? recorder.now() : null;
    const close = () => {
      if (since === null) return;
      const seconds = Math.min(DAY_SECONDS, Math.round((recorder.now() - since) / 1000));
      since = null;
      send(id, seconds, visit);
    };
    const stop = recorder.watch({
      hidden: close,
      shown: () => {
        since = recorder.now();
      },
    });
    return () => {
      stop();
      close();
    };
  }, [recorder, id]);
}
