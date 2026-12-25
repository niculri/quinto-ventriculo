// The published catalog for the panel, already built: read again only when the content version changes, because putting it
// together takes longer than everything else its pages ask for.
import type { Catalog } from '@qv/schema';
import type { Dependencies } from '../dependencies';
import type { ContentVersionReader } from './contentVersion';

/** For what changes without a publication: a migration, a copy of the database. */
const KEPT_SECONDS = 600;

export type PublishedCatalog = () => Promise<Catalog>;

export function publishedCatalog(
  deps: Dependencies,
  versions: ContentVersionReader,
): PublishedCatalog {
  let kept: { version: string; until: number; catalog: Catalog } | null = null;
  return async () => {
    // Asked before the catalog: a publication in between leaves the old version, and the next visit reads it again.
    const version = await versions.read();
    const now = deps.now();
    if (version !== null && kept?.version === version && kept.until > now) return kept.catalog;
    const catalog = await deps.repository.catalog();
    kept = version === null ? null : { version, until: now + KEPT_SECONDS, catalog };
    return catalog;
  };
}
