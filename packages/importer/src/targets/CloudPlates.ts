// «Atlas anatomía» in the content database (the draft) and its images in R2, incremental: the images and plates that
// changed, what left removed and, when something changed, the calls that make it searchable, a book at a time.
import { IMPORT_KEY_HEADER, apiPaths } from '@qv/schema/http';
import { ImportError } from '../ImportError';
import type { ProcessedImage } from '../media/images';
import type { PlatesBundle, PlatesReport } from '../plates/types';
import { emptyPlatesReport } from '../plates/types';
import { planPlates } from '../sync/plan';
import type { PlatesState } from '../sync/plan';
import { batches } from './cloud';
import type { CloudConfig } from './cloudConfig';
import { contentDatabase } from './contentDatabase';
import type { ContentDatabase, ContentSchema, FunctionName } from './contentDatabase';
import { r2Media, s3Media } from './r2';
import type { MediaStore } from './r2';
import type { PiecesConfig } from './pieces';

interface Pruned {
  plates: number;
  books: number;
  /** The books with terms to normalize. */
  normalize: string[];
  /** Whether the words have to be brought up to date. */
  refresh: boolean;
}

export interface CloudPlatesOptions {
  db: ContentDatabase<ContentSchema>;
  store: MediaStore;
  maxBatchBytes?: number;
  /** The database accepts at most 500. */
  maxBatchItems?: number;
  /** Images sent to the store at once: one at a time, each small image waits mostly on the network. */
  uploadConcurrency?: number;
}

export class CloudPlates {
  constructor(private readonly options: CloudPlatesOptions) {}

  static fromConfig(config: CloudConfig, schema: ContentSchema): CloudPlates {
    return new CloudPlates({ db: contentDatabase(config, schema), store: r2Media(config) });
  }

  static fromPiecesConfig(config: PiecesConfig, ask: typeof fetch = fetch): CloudPlates {
    const url = `${config.site}${apiPaths.importPlates()}`;
    const db: ContentDatabase = {
      async rpc(fn, args) {
        const res = await ask(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            [IMPORT_KEY_HEADER]: config.key,
            ...(config.login ? { Authorization: config.login } : {}),
          },
          body: JSON.stringify({ fn, args }),
        });
        const body = (await res.json().catch(() => null)) as {
          data?: unknown;
          message?: string;
        } | null;
        if (!res.ok) {
          return {
            data: null,
            error: { message: body?.message ?? `HTTP ${String(res.status)}` },
          };
        }
        return { data: body?.data, error: null };
      },
    };
    return new CloudPlates({ db, store: s3Media(config.region, config.bucket) });
  }

  private async call<T>(
    fn: FunctionName<ContentSchema>,
    args: Record<string, unknown>,
  ): Promise<T> {
    const r = await this.options.db.rpc(fn, args);
    if (r.error) throw new ImportError('cloud', `${fn}: ${r.error.message}`);
    return r.data as T;
  }

  async save(bundle: PlatesBundle, media: Map<string, ProcessedImage>): Promise<PlatesReport> {
    const report = emptyPlatesReport();
    const plan = planPlates(bundle, await this.call<PlatesState>('plate_import_state', {}));
    report.unchanged = plan.unchanged;
    // Images first: a plate saved with its hash already has its images in the store.
    const keys = [...new Set(plan.changed.flatMap((p) => [p.imageKey, p.thumbKey]))];
    await eachAtOnce(keys, this.options.uploadConcurrency ?? 8, async (key) => {
      if (await this.options.store.has(key)) {
        report.mediaExisting++;
        return;
      }
      const img = media.get(key);
      if (!img) throw new ImportError('material', `Falta la imagen ${key} en el paquete.`);
      await this.options.store.put(key, await img.read(), img.contentType);
      report.mediaUploaded++;
    });
    if (plan.catalog) {
      report.catalogChanged = await this.call<boolean>('save_plate_catalog', {
        c: { books: bundle.books, vocabulary: bundle.vocabulary },
      });
    }
    // (each plate's terms are normalized as it is saved: 80 plates keep a call near a second)
    const { maxBatchBytes = 2_000_000, maxBatchItems = 80 } = this.options;
    for (const batch of batches(plan.changed, maxBatchBytes, maxBatchItems)) {
      report.changed.push(...(await this.call<string[]>('save_plates', { items: batch })));
    }
    const pruned = await this.call<Pruned>('prune_plates', { keep: plan.keep });
    report.removed = pruned.plates;
    report.booksRemoved = pruned.books;
    report.termsRefreshed = await this.searchable(pruned);
    return report;
  }

  /** Each call works over a few thousand terms of one book, never the whole base. */
  private async searchable(pruned: Pruned): Promise<number> {
    for (const book of pruned.normalize) await this.untilDone('normalize_plate_terms', book);
    if (!pruned.refresh) return 0;
    const words = await this.call<{ books: string[] }>('refresh_plate_words', {});
    let terms = 0;
    for (const book of words.books) terms += await this.untilDone('index_plate_terms', book);
    return terms;
  }

  private async untilDone(fn: 'normalize_plate_terms' | 'index_plate_terms', book: string) {
    let written = 0;
    for (let left = Infinity; ; ) {
      const step = await this.call<{ written: number; left: number }>(fn, { book_id: book });
      written += step.written;
      if (step.left === 0) return written;
      if (step.left >= left) throw new ImportError('cloud', `${fn}: ${book} no avanza.`);
      left = step.left;
    }
  }
}

/** Runs `work` on every item, `limit` at a time; the first failure stops what has not started and is thrown. */
async function eachAtOnce<T>(items: readonly T[], limit: number, work: (item: T) => Promise<void>) {
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const item = items[next++]!;
      try {
        await work(item);
      } catch (e) {
        failed = true;
        throw e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}
