// How much of the footer is in sight, as `--footer-shown` on the frame: the right column, fixed to the window, gives
// it that room at its bottom, so the footer reads across the middle and right columns, as one line.
import { useEffect } from 'react';
import type { RefObject } from 'react';
import { onPageScroll } from '../../shared/lib/pageScroll';

export function useFooterShown(frameRef: RefObject<HTMLElement | null>, pathname: string) {
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let raf = 0;
    const measure = () => {
      const footer = document.getElementById('site-footer');
      const box = footer?.getBoundingClientRect();
      const shown = box ? Math.max(0, Math.min(box.height, window.innerHeight - box.top)) : 0;
      frame.style.setProperty('--footer-shown', `${String(Math.round(shown))}px`);
    };
    const later = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    measure();
    const stop = onPageScroll(later);
    window.addEventListener('resize', later);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later);
    observer?.observe(document.body);
    return () => {
      cancelAnimationFrame(raf);
      stop();
      window.removeEventListener('resize', later);
      observer?.disconnect();
    };
  }, [frameRef, pathname]);
}
