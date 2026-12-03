// How the API reads the images (and the card browser's indexes) of the media store.
export interface MediaObject {
  body: ReadableStream | ArrayBuffer | Uint8Array;
  contentType: string;
  etag?: string;
}

/** A page of the keys right under a folder (not those of its subfolders), in order. */
export interface MediaListing {
  keys: string[];
  /** To ask for the next page; null on the last one. */
  cursor: string | null;
}

export interface MediaStore {
  get(key: string): Promise<MediaObject | null>;
  has?(key: string): Promise<boolean>;
  /** The first page starts after `startAfter`; the next ones, at `cursor`. */
  list?(page: { folder: string; startAfter?: string; cursor?: string }): Promise<MediaListing>;
}
