// After writing the draft: the database computes here what «Publicaciones» reads, so the page opens with it ready.
import type { ContentDatabase } from './contentDatabase';

const READINGS = ['summary', 'plates', 'inputs'] as const;

/** One at a time, not to load the database the students read. False when it failed: the page computes it then. */
export async function warmReview(db: ContentDatabase): Promise<boolean> {
  try {
    for (const reading of READINGS) {
      const r = await db.rpc('release_reading', { reading });
      if (r.error) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** The line the import prints about it. */
export const warmLine = (ready: boolean) =>
  ready
    ? '· resumen de Publicaciones listo'
    : '· el resumen de Publicaciones no quedó listo: se calculará al abrir la página';
