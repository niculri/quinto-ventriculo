// Tells search engines the one address of the page: `<link rel="canonical">` on the www site, while a path is given.
import { useEffect } from 'react';
import { SITE_URL } from '@qv/schema';

export function useCanonical(path: string | null) {
  useEffect(() => {
    if (path === null) return;
    const link = document.createElement('link');
    link.rel = 'canonical';
    link.href = SITE_URL + path;
    document.head.append(link);
    return () => link.remove();
  }, [path]);
}
