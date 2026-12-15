// The curriculum at the window's full width: the site's menus, top bar and right column go away, as when studying;
// leaving it puts the page back where it was.
import { useLayoutEffect, useRef, useState } from 'react';
import { useFocusMode } from '../../../shared/ui/focus';

export function useWideMap() {
  const [wide, setWide] = useState(false);
  const scrollRef = useRef<number | null>(null);
  useFocusMode(wide, true);
  useLayoutEffect(() => {
    if (wide || scrollRef.current === null) return;
    window.scrollTo(0, scrollRef.current);
    scrollRef.current = null;
  }, [wide]);
  const change = (on: boolean) => {
    if (on) scrollRef.current = window.scrollY;
    setWide(on);
  };
  return [wide, change] as const;
}
