// Only the landing page and the legal pages may be indexed, each under its one www address.
import { useLocation } from 'react-router';
import { paths } from '../shared/lib/paths';
import { useCanonical } from '../shared/hooks/useCanonical';
import { useNoIndex } from '../shared/hooks/useNoIndex';

const INDEXABLE = new Set<string>([
  paths.landing(),
  paths.privacy,
  paths.terms,
  paths.about,
  paths.licenses,
]);

export function usePageIndexing() {
  const { pathname, search } = useLocation();
  const path = pathname.replace(/(.)\/+$/, '$1');
  // With a query (`?next=`, `?notice=`) the landing page is a copy of itself.
  const indexable = search === '' && INDEXABLE.has(path);
  useNoIndex(!indexable);
  useCanonical(indexable ? path : null);
}
