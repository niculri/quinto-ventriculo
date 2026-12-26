// «Publicaciones» piece by piece: keeping the versions the importer uploads and publishing them.
import type {
  AddedVersion,
  CardAnswer,
  PieceChanges,
  PieceDetail,
  PieceEntries,
  PieceHistory,
  PieceHistoryQuery,
  PieceUpload,
  PublicationRefusal,
  PublicationRequest,
  VersionStatus,
  WaitingPieces,
} from '@qv/schema/http';

export type PublicationOutcome =
  | { publication: number }
  | { refused: PublicationRefusal; item: string };

export interface Publishing {
  add(piece: PieceUpload): Promise<AddedVersion>;
  publish(request: PublicationRequest, by: string): Promise<PublicationOutcome>;
  /** «¿Es la misma tarjeta?»; null when that version asks no such thing (any more). */
  answer(id: string, version: number, answer: CardAnswer): Promise<VersionStatus | null>;
  /** The card browser's index of an assessment by the hash in its address, as JSON. */
  cardIndex(assessmentId: string, hash: string): Promise<string | null>;
  waiting(): Promise<WaitingPieces['pieces']>;
  history(query: PieceHistoryQuery): Promise<PieceHistory>;
  /** Null when there is no such piece. */
  piece(id: string): Promise<PieceDetail | null>;
  changes(id: string, version: number, after: number | null): Promise<PieceChanges>;
  entries(id: string, q: string): Promise<PieceEntries['entries']>;
  /** The number of the last one; 0 before the first. */
  last(): Promise<number>;
}

const missing = () => Promise.reject(new Error('publishing is not configured'));

export const NO_PUBLISHING: Publishing = {
  add: missing,
  publish: missing,
  answer: missing,
  cardIndex: () => Promise.resolve(null),
  waiting: missing,
  history: missing,
  piece: missing,
  changes: missing,
  entries: missing,
  last: missing,
};
