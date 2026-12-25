// The site in AWS: each course, article and test goes up as the next version of its piece, through the API, and its images
// to S3. Nothing is published, and nothing is taken off because it did not come.
import { CONTENT_SCHEMA_VERSION } from '@qv/schema';
import type { ContentBundle } from '@qv/schema';
import {
  AddedVersion,
  IMPORT_KEY_HEADER,
  apiPaths,
  courseDocuments,
  pieceId,
} from '@qv/schema/http';
import type { PieceUpload } from '@qv/schema/http';
import { ImportError } from '../ImportError';
import type { ProcessedImage } from '../media/images';
import { emptyReport } from '../sync/report';
import type { Report } from '../sync/report';
import { FULL, inScope } from '../sync/scope';
import type { SaveScope } from '../sync/scope';
import { inPool } from './browseIndex';
import { s3Media } from './r2';
import type { MediaStore } from './r2';
import type { Target } from './target';

interface PiecesConfig {
  site: string;
  key: string;
  /** What staging's door asks for: `Basic …`. */
  login: string | undefined;
  region: string;
  bucket: string;
  by: string;
}

export function piecesConfigFromEnv(env: NodeJS.ProcessEnv): PiecesConfig {
  const names = ['QV_AWS_SITE', 'QV_IMPORT_KEY', 'AWS_REGION', 'QV_MEDIA_BUCKET'] as const;
  const missing = names.filter((n) => !env[n]);
  if (missing.length) {
    throw new ImportError('environment', `Faltan variables de entorno: ${missing.join(', ')}`);
  }
  return {
    site: env.QV_AWS_SITE!.replace(/\/+$/, ''),
    key: env.QV_IMPORT_KEY!,
    login: env.QV_STAGING_LOGIN,
    region: env.AWS_REGION!,
    bucket: env.QV_MEDIA_BUCKET!,
    by: env.QV_IMPORT_BY ?? 'importador',
  };
}

export interface PieceOptions {
  /** Answers the API's status and body for a piece. */
  send(id: string, piece: PieceUpload): Promise<{ status: number; body: unknown }>;
  store: MediaStore;
  by: string;
  log?: (line: string) => void;
}

const KINDS = { course: 'Ramo', note: 'Apunte', quiz: 'Test' } as const;

function changesOf({ summary, version }: AddedVersion): string {
  if (!summary || version === 1) return '';
  const counts = [
    [summary.added, 'nuevas'],
    [summary.changed, 'con cambios'],
    [summary.removed, 'quitadas'],
    [summary.answers, 'con otra respuesta o enunciado'],
  ] as const;
  const said = counts.filter(([n]) => n > 0).map(([n, what]) => `${String(n)} ${what}`);
  return said.length ? ` (${said.join(', ')})` : '';
}

export class PieceTarget implements Target {
  constructor(private readonly options: PieceOptions) {}

  static fromConfig(config: PiecesConfig): PieceTarget {
    return new PieceTarget({
      store: s3Media(config.region, config.bucket),
      by: config.by,
      log: (line) => {
        console.log(line);
      },
      async send(id, piece) {
        const r = await fetch(config.site + apiPaths.addVersion(id), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            [IMPORT_KEY_HEADER]: config.key,
            ...(config.login ? { 'X-Qv-Login': config.login } : {}),
          },
          body: JSON.stringify(piece),
        });
        return { status: r.status, body: await r.json().catch(() => null) };
      },
    });
  }

  async save(
    bundle: ContentBundle,
    media: Map<string, ProcessedImage>,
    scope: SaveScope = FULL,
  ): Promise<Report> {
    const report = emptyReport();
    const base = { schemaVersion: CONTENT_SCHEMA_VERSION, by: this.options.by, media: [] };
    // The courses first: the articles and the tests are published after theirs.
    for (const document of courseDocuments(bundle)) {
      if (scope.assessments && !document.assessments.some((a) => inScope(scope, a.id))) continue;
      await this.add({ ...base, kind: 'course', document }, media, report);
    }
    for (const document of scope.notes ? bundle.notes : []) {
      const piece = { ...base, kind: 'note', media: document.media, document } as const;
      const created = await this.add(piece, media, report);
      (created ? report.changedNotes : report.unchangedNotes).push(document.id);
    }
    for (const document of (scope.tests ?? true) ? bundle.quizzes : []) {
      const piece = { ...base, kind: 'quiz', media: document.media, document } as const;
      const created = await this.add(piece, media, report);
      (created ? report.changedQuizzes : report.unchangedQuizzes).push(document.id);
    }
    if (scope.decks) this.options.log?.('· los mazos todavía no suben a este sitio');
    return report;
  }

  /** Whether it is a new version. The images go only when the site says some are missing. */
  private async add(
    piece: PieceUpload,
    media: Map<string, ProcessedImage>,
    report: Report,
  ): Promise<boolean> {
    const id = pieceId(piece);
    let answer = await this.options.send(id, piece);
    if (codeOf(answer.body) === 'images_missing') {
      await this.uploadImages(piece.media, media, report);
      answer = await this.options.send(id, piece);
    } else {
      report.mediaExisting += piece.media.length;
    }
    const added = AddedVersion.safeParse(answer.body);
    if (answer.status !== 200 || !added.success) {
      const said = (answer.body as { message?: string } | null)?.message;
      throw new ImportError('cloud', `${id}: ${said ?? `respondió ${String(answer.status)}`}`);
    }
    if (added.data.created) {
      const { version, warnings } = added.data;
      const withdrawn = warnings.length ? ' ⚠ usa imágenes retiradas' : '';
      const { document } = piece;
      const name = 'title' in document ? document.title : document.name;
      this.options.log?.(
        `· ${KINDS[piece.kind]} «${name}»: versión ${String(version)}${changesOf(added.data)}${withdrawn}`,
      );
    }
    return added.data.created;
  }

  private async uploadImages(
    keys: readonly string[],
    media: Map<string, ProcessedImage>,
    report: Report,
  ): Promise<void> {
    await inPool(keys, 16, async (key) => {
      if (await this.options.store.has(key)) {
        report.mediaExisting++;
        return;
      }
      const image = media.get(key);
      if (!image) throw new ImportError('material', `Falta la imagen ${key} en el paquete.`);
      await this.options.store.put(key, await image.read(), image.contentType);
      report.mediaUploaded++;
    });
  }
}

const codeOf = (body: unknown) => (body as { error?: string } | null)?.error;
