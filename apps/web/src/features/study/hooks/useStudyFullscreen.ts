// Fullscreen mode for Anki study screens: hides the site's top bar via FocusMode and syncs with the browser's
// Fullscreen API when available, falling back to full-window mode if the browser blocks or lacks it.
import { useEffect, useState } from 'react';
import { useFocusMode } from '../../../shared/ui/focus';

function enterBrowserFullscreen(): void {
  if (document.fullscreenElement) return;
  const el = document.documentElement as HTMLElement & {
    requestFullscreen?: () => Promise<void>;
  };
  if (typeof el.requestFullscreen === 'function') {
    void el.requestFullscreen().catch(() => undefined);
  }
}

function exitBrowserFullscreen(): void {
  if (!document.fullscreenElement) return;
  const doc = document as Document & { exitFullscreen?: () => Promise<void> };
  if (typeof doc.exitFullscreen === 'function') {
    void doc.exitFullscreen().catch(() => undefined);
  }
}

export function useStudyFullscreen(): { fullscreen: boolean; toggle: () => void } {
  const [fullscreen, setFullscreen] = useState(false);
  useFocusMode(fullscreen, true);

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      exitBrowserFullscreen();
    };
  }, []);

  const toggle = () => {
    if (fullscreen) {
      setFullscreen(false);
      exitBrowserFullscreen();
    } else {
      setFullscreen(true);
      enterBrowserFullscreen();
    }
  };

  return { fullscreen, toggle };
}
