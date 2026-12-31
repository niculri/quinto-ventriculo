// In-page fullscreen mode for study, test and reading screens: hides site chrome via FocusMode without invoking
// the browser's native Fullscreen API.
import { useState } from 'react';
import { useFocusMode } from './focus';

export function useFullscreen(options?: { active?: boolean; baseFocus?: boolean }): {
  fullscreen: boolean;
  toggle: () => void;
} {
  const active = options?.active ?? true;
  const baseFocus = options?.baseFocus ?? false;
  const [wantFullscreen, setWantFullscreen] = useState(false);
  const [prevActive, setPrevActive] = useState(active);
  if (prevActive !== active) {
    setPrevActive(active);
    if (!active && wantFullscreen) setWantFullscreen(false);
  }
  const fullscreen = active && wantFullscreen;
  useFocusMode(active && (baseFocus || fullscreen), fullscreen);

  const toggle = () => {
    if (!active) return;
    setWantFullscreen((v) => !v);
  };

  return { fullscreen, toggle };
}
