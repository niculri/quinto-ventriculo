// Detects rage clicks (3+ clicks on the same element within 1 s) and slow initial page loads (> 3 s) anonymously.
import { useEffect, useEffectEvent, useRef } from 'react';
import { useApi } from '../../../shared/hooks/useApi';
import { countFriction } from '../api/count';

const RAGE_WINDOW_MS = 1000;
const RAGE_COUNT = 3;
const SLOW_LOAD_MS = 3000;

export function useFrictionWatch(pathname: string, enabled: boolean) {
  const api = useApi();
  const clicksRef = useRef<{ target: EventTarget | null; times: number[] }>({
    target: null,
    times: [],
  });
  const checkedLoadRef = useRef(false);

  const onClick = useEffectEvent((e: MouseEvent) => {
    const now = Date.now();
    const prev = clicksRef.current;
    const same = prev.target === e.target;
    const recent = same ? prev.times.filter((t) => now - t <= RAGE_WINDOW_MS) : [];
    recent.push(now);
    clicksRef.current = { target: e.target, times: recent };
    if (recent.length >= RAGE_COUNT) {
      clicksRef.current = { target: null, times: [] };
      countFriction(api, 'rage_click', pathname);
    }
  });

  useEffect(() => {
    if (!enabled) return;
    const listener = (e: MouseEvent) => onClick(e);
    window.addEventListener('click', listener);
    return () => window.removeEventListener('click', listener);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || checkedLoadRef.current) return;
    checkedLoadRef.current = true;
    const nav = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (nav && nav.domContentLoadedEventEnd > SLOW_LOAD_MS) {
      countFriction(api, 'slow_load', pathname);
    }
  }, [api, enabled, pathname]);
}
