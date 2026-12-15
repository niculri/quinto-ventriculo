// Focus mode: a screen that wants the whole window (a test's questions, studying a deck) hides the site's menu while
// it is on screen; a wide one (the curriculum at full width) hides the top bar too and drops the site's width.
import { createContext, use, useEffect } from 'react';

export type FocusMode = 'off' | 'focus' | 'wide';

export const FocusContext = createContext<(mode: FocusMode) => void>(() => undefined);

export function useFocusMode(on: boolean, wide = false): void {
  const setFocus = use(FocusContext);
  const mode: FocusMode = on ? (wide ? 'wide' : 'focus') : 'off';
  useEffect(() => {
    setFocus(mode);
    return () => setFocus('off');
  }, [mode, setFocus]);
}
