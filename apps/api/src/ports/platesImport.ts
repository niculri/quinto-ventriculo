// Port for `POST /api/import/plates`: runs incremental plate import RPCs on the content DB.
import type { PlateImportRpc } from '@qv/schema/http';

export interface PlatesImporter {
  call(fn: PlateImportRpc, args: Record<string, unknown>): Promise<unknown>;
}

export const NO_PLATES_IMPORTER: PlatesImporter = {
  /* v8 ignore next -- only reached if /api/import/plates is called without an importer configured */
  call: () => Promise.reject(new Error('plates importer not configured')),
};
