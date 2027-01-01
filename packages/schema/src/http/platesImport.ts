// Contract for `POST /api/import/plates`: incremental «Atlas anatomía» upload to AWS.
import { z } from 'zod';

const PLATE_IMPORT_RPCS = [
  'plate_import_state',
  'save_plate_catalog',
  'save_plates',
  'prune_plates',
  'normalize_plate_terms',
  'refresh_plate_words',
  'index_plate_terms',
] as const;

export type PlateImportRpc = (typeof PLATE_IMPORT_RPCS)[number];

export const PlateImportRequest = z
  .object({
    fn: z.enum(PLATE_IMPORT_RPCS),
    args: z.record(z.string(), z.unknown()),
  })
  .strict();
export type PlateImportRequest = z.infer<typeof PlateImportRequest>;
