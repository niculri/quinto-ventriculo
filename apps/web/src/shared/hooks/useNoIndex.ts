// Asks search engines not to index the page while `on`: a `<meta name="robots" content="noindex">` in the head.
import { useEffect } from 'react';

export function useNoIndex(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.append(meta);
    return () => meta.remove();
  }, [on]);
}
