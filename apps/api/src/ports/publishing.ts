// «Publicaciones» piece by piece: keeping the versions the importer uploads and publishing them.
import type {
  AddedVersion,
  PieceUpload,
  PublicationRefusal,
  PublicationRequest,
} from '@qv/schema/http';

export type PublicationOutcome =
  | { publication: number }
  | { refused: PublicationRefusal; item: string };

export interface Publishing {
  add(piece: PieceUpload): Promise<AddedVersion>;
  publish(request: PublicationRequest, by: string): Promise<PublicationOutcome>;
  /** The number of the last one; 0 before the first. */
  last(): Promise<number>;
}

const missing = () => Promise.reject(new Error('publishing is not configured'));

export const NO_PUBLISHING: Publishing = { add: missing, publish: missing, last: missing };
