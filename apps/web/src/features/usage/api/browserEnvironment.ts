// The browser as the usage recorder sees it: the clock, the kind of device, the tab hiding and a timer.
import type { ActivityEnvironment } from './ActivityRecorder';
import { deviceOf } from '../model/device';

export function browserEnvironment(): ActivityEnvironment {
  return {
    now: () => Date.now(),
    device: () =>
      deviceOf({
        shortSide: Math.min(window.screen.width, window.screen.height),
        coarsePointer:
          typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches,
      }),
    visible: () => document.visibilityState === 'visible',
    watchPage(watcher) {
      let hidden = document.visibilityState === 'hidden';
      const change = () => {
        const now = document.visibilityState === 'hidden';
        if (now === hidden) return;
        hidden = now;
        if (now) watcher.hidden();
        else watcher.shown();
      };
      // `pagehide` too: some browsers close a tab without telling it is hidden.
      const leave = () => {
        if (hidden) return;
        hidden = true;
        watcher.hidden();
      };
      const back = () => {
        if (document.visibilityState === 'visible') change();
      };
      document.addEventListener('visibilitychange', change);
      window.addEventListener('pagehide', leave);
      window.addEventListener('pageshow', back);
      return () => {
        document.removeEventListener('visibilitychange', change);
        window.removeEventListener('pagehide', leave);
        window.removeEventListener('pageshow', back);
      };
    },
    every(ms, run) {
      const id = window.setInterval(run, ms);
      return () => {
        window.clearInterval(id);
      };
    },
  };
}
