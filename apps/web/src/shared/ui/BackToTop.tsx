// «Volver al inicio» at the top of the right column: back to the page's top, smoothly unless motion is reduced.
import { ArrowUp } from 'lucide-react';
import { scrollPageTo } from '../lib/pageScroll';
import { sharedStrings } from '../strings/shared.strings';

export function BackToTop({ onClick }: { onClick?: () => void }) {
  const toTop = () => {
    onClick?.();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollPageTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  };
  return (
    <button
      type="button"
      onClick={toTop}
      className="mb-3 inline-flex items-center gap-1.5 rounded-md py-1 text-meta text-muted transition-colors hover:text-ink"
    >
      <ArrowUp className="size-3.5" aria-hidden="true" />
      {sharedStrings.backHome}
    </button>
  );
}
