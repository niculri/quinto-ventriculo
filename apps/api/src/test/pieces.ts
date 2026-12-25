// The API of AWS over a content database (PGlite) that publishes by pieces, with an administrator and a student.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ContentBundle } from '@qv/schema';
import { createDatabase } from '@qv/db/testing';
import { databaseOf } from '../adapters/postgres/call';
import { postgresContentClient, postgresRawRpc } from '../adapters/postgres/contentClient';
import { postgresPublishing, withPublications } from '../adapters/postgres/publishing';
import { supabaseRepository } from '../adapters/supabase/content';
import { supabaseContentVersion } from '../adapters/supabase/contentVersion';
import { createApp } from '../app';
import { MediaSigner } from '../services/mediaSigner';
import { connectionsTo } from './connections';

const AWS = join(import.meta.dirname, '../../../../db/content/aws');
export const PIECES_ADMIN = 'dueno@ug.uchile.cl';
export const PIECES_KEY = 'clave-de-prueba';

/** The content database as AWS has it. */
export async function piecesDatabase() {
  const db = await createDatabase('content');
  for (const file of readdirSync(AWS).sort()) await db.exec(readFileSync(join(AWS, file), 'utf8'));
  return db;
}

export async function piecesApp(images: readonly string[] = []) {
  const db = await piecesDatabase();
  const database = databaseOf(connectionsTo(db).connections);
  const client = postgresContentClient(database);
  const publishing = postgresPublishing(database);
  const stored = new Set(images);
  const app = createApp({
    verifier: { verify: async (email) => ({ id: email, email }) },
    admins: { isAdmin: async (email) => email === PIECES_ADMIN },
    repository: supabaseRepository('', '', 'public', client, postgresRawRpc(database, 'public')),
    contentVersion: withPublications(supabaseContentVersion(client), publishing),
    publishing,
    importKey: PIECES_KEY,
    media: { get: async () => null, has: async (key) => stored.has(key) },
    signer: new MediaSigner('only-for-the-tests-0123456789abcdef'),
  });
  const call = (path: string, email: string, body?: unknown, headers = {}) =>
    app.request(path, {
      headers: { Authorization: `Bearer ${email}`, ...headers },
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
    });
  return { app, db, publishing, stored, call };
}

const date = '2026-11-20T12:00:00.000Z';
export const PIECES: ContentBundle = {
  semesters: [{ number: 2, name: '2° Semestre' }],
  courses: [{ id: 'fisica', semester: 2, name: 'Física', emoji: '🧲', position: 1 }],
  assessments: [{ id: 'fisica/certamen-1', courseId: 'fisica', name: 'Certamen 1', position: 1 }],
  notes: [
    {
      id: 'AP-F-1',
      slug: 'fluidos',
      courseId: 'fisica',
      assessmentId: 'fisica/certamen-1',
      kind: 'lecture',
      title: 'Fluidos',
      position: 1,
      updatedAt: date,
      sources: [],
      html: '<p>Agua</p>',
      toc: [],
      sections: [{ anchor: '', title: 'Fluidos', level: 1, text: 'Agua' }],
      hash: 'h1',
      media: ['notes/a.webp'],
    },
  ],
  ankiNoteTypes: [],
  ankiPresets: [],
  ankiDecks: [],
  ankiNotes: [],
  quizzes: [],
};
