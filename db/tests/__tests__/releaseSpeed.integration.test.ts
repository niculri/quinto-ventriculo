// Publishing, undoing and the panel fast enough for Supabase, where PostgREST cuts each call at 8 s; also the digests
// and the last publication made before the migration, which can still be undone.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { CloudTarget } from '@qv/importer';
import type { MediaStore } from '@qv/importer';
import {
  AN,
  BC,
  ankiNote,
  article,
  decksOf,
  everything,
  quiz,
  serviceRpc,
  withHash,
} from '../helpers/importFixtures';
import type { Parts } from '../helpers/importFixtures';
import { applyMigration, createDatabase, closeAfterEachTest } from '../pglite';
import { saveParts } from '../helpers/content';
import { queriesOn } from '../helpers/queries';
import { discardTask, publishToTheEnd, revertToTheEnd } from '../helpers/releases';

closeAfterEachTest();

const MIGRATION = '20261113000000_publish_speed.sql';
const BIG = ['anki_cards', 'anki_notes'];

let db: PGlite;
const store: MediaStore = { has: async () => true, put: async () => {} };
const published = new CloudTarget({ db: serviceRpc(() => db, []), store });
const draft = new CloudTarget({ db: serviceRpc(() => db, [], 'draft'), store });
const { q, service } = queriesOn(() => db);

const small = (): Parts => {
  const p = everything();
  p.notes[0] = article('AP-BC-C2-08', BC, 'Transcripción corregida', 1);
  p.ankiNotes[0] = ankiNote('bc-1', BC, 'uno corregido');
  return p;
};

async function markAll() {
  const fp = (await service<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
  for (const mark of ['phone', 'answers']) {
    await service('select public.set_release_mark($1, $2, true, $3)', [fp, mark, 'dueño']);
  }
  return fp;
}
type Run = Parameters<typeof publishToTheEnd>[0];
const publishOn = (run: Run, fp: string) =>
  publishToTheEnd(run, {
    fingerprint: fp,
    title: 'Prueba',
    schemaVersion: 1,
    checks: { blocking: 0, ready: true },
    by: 'dueño',
  }) as Promise<Record<string, unknown> & { id: number }>;
const revertOn = (run: Run, id: number) => revertToTheEnd(run, id, 'dueño');

async function publicContent() {
  const out: Record<string, string> = {};
  for (const { tbl } of await q<{ tbl: string }>(
    'select tbl from public.release_tables() order by ord',
  )) {
    out[tbl] = (
      await q<{ r: string }>(
        `select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text), '[]')::text as r from public.${tbl} x`,
      )
    )[0]!.r;
  }
  return out;
}

/**
 * How many times `call` (a publication or an undoing to the end) reads each big table whole (sequential scans), in its own transaction, as service_role. PGlite
 * cannot reproduce Supabase's times (another machine, another disk, 2 MB of work_mem there), so the tests count what
 * the speed comes from: each whole read of a big table grows with all the content of the site, not with what changes.
 */
async function scansOf(call: (run: Run) => Promise<Record<string, unknown>>) {
  const counts = `select n.nspname || '.' || c.relname as t, pg_stat_get_xact_numscans(c.oid) as n
                    from pg_class c join pg_namespace n on n.oid = c.relnamespace
                   where n.nspname in ('public', 'draft') and c.relname = any ($1) order by 1`;
  return db.transaction(async (tx) => {
    await tx.exec('set local role service_role');
    // (the counters of the transaction start where the last one left them: what counts is the difference)
    const before = (await tx.query<{ t: string; n: string }>(counts, [BIG])).rows;
    const r = await call(async (sql, params) => (await tx.query<never>(sql, params)).rows);
    const after = (await tx.query<{ t: string; n: string }>(counts, [BIG])).rows;
    const scans = Object.fromEntries(
      after.map((a, i) => [a.t, Number(a.n) - Number(before[i]!.n)]),
    );
    return { r, scans };
  });
}

async function withVolume() {
  await saveParts(published, everything());
  await db.exec(`
    insert into public.anki_notes (guid, note_type_id, fields, tags, code, version, hash, updated_at)
    select 'syn-' || i, n.note_type_id, jsonb_build_object('Frente', 'Pregunta ' || i), '{}', 'T-SYN-' || i, 1,
           md5('v1-' || i), now()
      from generate_series(1, 2000) i, (select note_type_id from public.anki_notes limit 1) n;
    insert into public.anki_cards (note_guid, ord, deck_id, front_html, back_html, sort_field)
    select 'syn-' || i, o, c.deck_id, '<p>Frente ' || i || '</p>', '<p>Reverso ' || i || '</p>', 'syn ' || i
      from generate_series(1, 2000) i, generate_series(0, 1) o, (select deck_id from public.anki_cards limit 1) c`);
  await q('analyze');
  await service('select public.reset_draft()');
}

describe('how many times publishing and undoing read the big tables whole', () => {
  beforeEach(async () => {
    db = await createDatabase('content');
    await withVolume();
  });

  it('a small publication reads each big table of each schema at most 4 times, and undoing it, once', async () => {
    await saveParts(draft, small());
    const fp = await markAll();
    const pub = await scansOf((run) => publishOn(run, fp));
    expect(
      (pub.r as { changes: Record<string, { update: number }> }).changes.anki_notes!.update,
    ).toBe(1);
    // The digest of each schema (one pass) and the insert, update and delete of each table (one pass each).
    for (const t of BIG) {
      expect(pub.scans[`public.${t}`], `public.${t}`).toBeLessThanOrEqual(4);
      expect(pub.scans[`draft.${t}`], `draft.${t}`).toBeLessThanOrEqual(5);
    }
    const rev = await scansOf((run) => revertOn(run, (pub.r as { id: number }).id));
    for (const t of BIG) {
      expect(rev.scans[`public.${t}`], `public.${t}`).toBeLessThanOrEqual(1);
      expect(rev.scans[`draft.${t}`], `draft.${t}`).toBe(0);
    }
  });

  it('the panel’s summary reads each big table of each schema at most 3 times', async () => {
    await saveParts(draft, small());
    const s = await scansOf(
      async (run) =>
        (await run<{ r: Record<string, unknown> }>('select public.release_summary() as r'))[0]!.r,
    );
    expect(s.r).toHaveProperty('fingerprint');
    for (const t of BIG) {
      expect(s.scans[`public.${t}`], `public.${t}`).toBeLessThanOrEqual(3);
      expect(s.scans[`draft.${t}`], `draft.${t}`).toBeLessThanOrEqual(3);
    }
  });
});

describe('the digests', () => {
  beforeEach(async () => {
    db = await createDatabase('content');
    await saveParts(published, everything());
    await service('select public.reset_draft()');
  });

  it('do not depend on the order of the rows, and come back with the rows', async () => {
    const d = async () =>
      (await q<{ d: unknown }>(`select public.release_digests('draft') as d`))[0]!.d;
    const a = await d();
    expect(a).toEqual(
      await q<{ d: unknown }>(`select public.release_digests('public') as d`).then((r) => r[0]!.d),
    );
    await db.exec(`create temporary table t as select * from draft.anki_cards;
             delete from draft.anki_cards where true;
             insert into draft.anki_cards select * from t order by note_guid desc, ord desc;`);
    expect(await d()).toEqual(a);
    await q(`update draft.anki_cards set front_html = front_html || ' ' where note_guid = 'bc-1'`);
    const b = await d();
    expect(b).not.toEqual(a);
    expect((b as Record<string, unknown>).anki_notes).toEqual(
      (a as Record<string, unknown>).anki_notes,
    );
    await q(
      `update draft.anki_cards set front_html = left(front_html, -1) where note_guid = 'bc-1'`,
    );
    expect(await d()).toEqual(a);
  });

  it('release_fingerprint() is the one publishing checks (a mark made for it lets publish)', async () => {
    await saveParts(draft, small());
    const fp = await markAll();
    const r = await publishOn(service, fp);
    expect(r.id).toBe(1);
    const [row] = await q<{ fingerprint: string; ok: boolean }>(
      `select r.fingerprint, r.public_fingerprint = public.release_schema_fingerprint('public')
              and r.public_digests = public.release_digests('public') as ok
         from public.releases r where r.id = 1`,
    );
    expect(row).toEqual({ fingerprint: fp, ok: true });
  });
});

describe('a publication made before this migration', () => {
  beforeEach(async () => {
    db = await createDatabase('content', [], MIGRATION);
    await saveParts(published, everything());
    await service('select public.reset_draft()');
    await saveParts(draft, small());
  });

  async function publishBefore() {
    const fp = await markAll();
    return (await publishOn(service, fp)).id;
  }

  it('can still be undone, byte for byte, if public is as it left it', async () => {
    const before = await publicContent();
    const id = await publishBefore();
    expect(await publicContent()).not.toEqual(before);
    await applyMigration(db, 'content', MIGRATION);
    const [r] = await q<{ digests: boolean }>(
      'select before_digests is not null and public_digests is not null as digests from public.releases where id = $1',
      [id],
    );
    expect(r!.digests).toBe(true);
    await revertOn(service, id);
    expect(await publicContent()).toEqual(before);
  });

  it('if public changed after it, the migration leaves it without digests and undoing is refused as before', async () => {
    const id = await publishBefore();
    await q(`update public.anki_notes set fields = fields || '{"Reverso": "8"}', hash = hash || '+'
              where guid = 'an-1'`);
    await q(`update draft.anki_notes set fields = fields || '{"Reverso": "8"}', hash = hash || '+'
              where guid = 'an-1'`);
    await applyMigration(db, 'content', MIGRATION);
    const [r] = await q<{ digests: boolean }>(
      'select public_digests is not null as digests from public.releases where id = $1',
      [id],
    );
    expect(r!.digests).toBe(false);
    await expect(revertOn(service, id)).rejects.toThrow(/revert_release: public_changed/);
  });
});

const changed = (): Parts => {
  const p = everything();
  const inDeck = (n: ReturnType<typeof ankiNote>, deckId: string) => {
    const { hash: _hash, updatedAt, ...rest } = n;
    return {
      ...withHash({ ...rest, cards: rest.cards.map((c) => ({ ...c, deckId })) }),
      updatedAt,
    };
  };
  p.notes[0] = article('AP-BC-C2-08', BC, 'Transcripción corregida', 1);
  p.notes.push(article('AP-BC-C2-10', BC, 'Núcleo', 3));
  p.ankiNotes = p.ankiNotes.filter((n) => n.guid !== 'bc-3');
  p.ankiNotes[0] = ankiNote('bc-1', BC, 'uno corregido');
  p.ankiNotes[1] = inDeck(ankiNote('bc-2', BC, 'dos'), decksOf(BC).at(-2)!.id);
  p.ankiNotes.push(ankiNote('an-2', AN, 'cinco'));
  p.quizzes[0] = quiz('practica-bc', BC, ['¿Uno, de otra forma?']);
  return p;
};
const publishNow = async () => {
  const fp = await markAll();
  return await publishOn(service, fp);
};
/** A trigger of public whose function is outside public (the draft does not copy it, and the shape stays the same). */
const trigger = (sql: string) =>
  db.exec(`create schema if not exists probe;
           create or replace function probe.skip() returns trigger language plpgsql as $$ begin return null; end $$;
           create or replace function probe.again() returns trigger language plpgsql as $$
             begin insert into public.quiz_questions select (old).*; return null; end $$;
           ${sql}`);

describe('what the row checks of publishing and undoing catch', () => {
  beforeEach(async () => {
    db = await createDatabase('content');
    await saveParts(published, everything());
    await service('select public.reset_draft()');
  });

  it('a row of public that publishing could not write in, or take out, refuses the publication (nothing written)', async () => {
    await saveParts(draft, changed());
    const before = await publicContent();
    await trigger(`create trigger probe_in before insert on public.anki_cards for each row
                     when (new.note_guid = 'an-2') execute function probe.skip();`);
    await expect(publishNow()).rejects.toThrow(
      /after publishing, the draft is not what is published: anki_cards/,
    );
    await discardTask(service);
    await db.exec('drop trigger probe_in on public.anki_cards');
    await trigger(`create trigger probe_out before delete on public.quiz_questions for each row
                     execute function probe.skip();`);
    await expect(publishNow()).rejects.toThrow(
      /after publishing, the draft is not what is published: quiz_questions/,
    );
    await discardTask(service);
    await db.exec('drop trigger probe_out on public.quiz_questions');
    await trigger(`create trigger probe_back after delete on public.quiz_questions for each row
                     execute function probe.again();`);
    await expect(publishNow()).rejects.toThrow(
      /after publishing, the draft is not what is published: quiz_questions/,
    );
    await discardTask(service);
    await db.exec('drop trigger probe_back on public.quiz_questions');
    expect(await publicContent()).toEqual(before);
    expect(await q('select * from public.releases')).toEqual([]);
    expect((await publishNow()).id).toBe(1);
  });

  it('undoing that could not take out a row the publication added is refused (public as the publication left it)', async () => {
    await saveParts(draft, changed());
    const { id } = await publishNow();
    const after = await publicContent();
    await trigger(`create trigger probe_stay before delete on public.notes for each row
                     when (old.id = 'AP-BC-C2-10') execute function probe.skip();`);
    await expect(revertOn(service, id)).rejects.toThrow(
      /after undoing, public is not what it was before the publication/,
    );
    await db.exec('drop trigger probe_stay on public.notes');
    expect(await publicContent()).toEqual(after);
    await revertOn(service, id);
  });

  // The row checks of publishing and undoing see only the rows they write, so a trigger or a foreign key action that
  // writes other rows would go unseen: a new one has to be checked against those row checks first.
  it('the triggers and foreign key actions of the tables a publication writes are the known ones', async () => {
    const triggers = await q<{ t: string }>(
      `select c.relname || '.' || g.tgname || ' ' || p.proname as t
         from public.release_tables() x
         join pg_class c on c.oid = format('public.%I', x.tbl)::regclass
         join pg_trigger g on g.tgrelid = c.oid and not g.tgisinternal
         join pg_proc p on p.oid = g.tgfoid
        -- (release_note_write, after each statement, only writes down that the table was written)
        where g.tgname <> 'release_note_write'
        order by 1`,
    );
    expect(triggers.map((r) => r.t)).toEqual([
      'anki_cards.anki_card_added anki_card_changed',
      'anki_cards.anki_card_moved anki_card_changed',
      'anki_cards.anki_card_removed anki_card_changed',
      'notes.notes_restore_version restore_note_version',
    ]);
    // On delete only «no action» or «cascade» (publishing deletes the children first, undoing restores them first),
    // on update only «no action», and always to the primary key of the parent.
    const keys = await q<{ fk: string; del: string; upd: string; to_pk: boolean }>(
      `select c.conrelid::regclass::text || ' → ' || c.confrelid::regclass::text as fk, c.confdeltype as del,
              c.confupdtype as upd,
              exists (select from pg_constraint k where k.conrelid = c.confrelid and k.contype = 'p'
                         and k.conkey = c.confkey) as to_pk
         from pg_constraint c
        where c.contype = 'f' and c.conrelid in (select format('public.%I', x.tbl)::regclass
                                                   from public.release_tables() x)
        order by 1`,
    );
    expect(keys.filter((k) => !['a', 'c'].includes(k.del) || k.upd !== 'a' || !k.to_pk)).toEqual(
      [],
    );
  });
});

describe('the migration on a database like production', () => {
  async function everythingOf(schema: 'public' | 'draft') {
    const names = (
      await q<{ tbl: string }>('select tbl from public.release_tables() order by ord')
    ).map((r) => r.tbl);
    if (schema === 'public') {
      names.push(
        'unpublished_note_versions',
        'anki_card_changes',
        'release_versions',
        'release_changes',
      );
    }
    const out: Record<string, string> = {};
    for (const t of names) {
      out[t] = (
        await q<{ r: string }>(
          `select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text), '[]')::text as r from ${schema}.${t} x`,
        )
      )[0]!.r;
    }
    return out;
  }
  const releases = () =>
    q(
      `select id, status, title, schema_version, fingerprint, before_fingerprint, public_fingerprint, shape, checks,
              changes, published_by, published_at, reverted_by, reverted_at
         from public.releases order by id`,
    );
  const summary = async () => {
    const { fingerprint: _fp, ...rest } = (
      await service<{ r: Record<string, unknown> }>('select public.release_summary() as r')
    )[0]!.r;
    return rest;
  };
  const log = async () =>
    (await service<{ r: unknown }>('select public.release_log(50) as r'))[0]!.r;

  // Production before the migration: release 1 published and undone, the same change published again as release 2
  // (with its release_changes), and the draft equal to what is published.
  it('keeps the records, the panel and the content as they were, and release 2 can be undone byte for byte', async () => {
    db = await createDatabase('content', [], MIGRATION);
    await saveParts(published, everything());
    await service('select public.reset_draft()');
    const original = await everythingOf('public');
    await saveParts(draft, small());
    const first = await publishNow();
    await revertOn(service, first.id);
    const second = await publishNow();
    expect(second.id).toBe(2);
    const before = {
      public: await everythingOf('public'),
      draft: await everythingOf('draft'),
      releases: await releases(),
      summary: await summary(),
      log: await log(),
    };

    await applyMigration(db, 'content', MIGRATION);
    expect(await q('select * from public.draft_drift()')).toEqual([]);
    expect(await q('select * from public.draft_pending_changes()')).toEqual([]);
    expect(await everythingOf('public')).toEqual(before.public);
    expect(await everythingOf('draft')).toEqual(before.draft);
    expect(await summary()).toEqual(before.summary);
    expect(await log()).toEqual(before.log);
    const after = await releases();
    expect(after[0]).toEqual(before.releases[0]);
    const { before_fingerprint: _b, public_fingerprint: _p, ...rest2 } = after[1]!;
    const { before_fingerprint: _bb, public_fingerprint: _pp, ...was2 } = before.releases[1]!;
    expect(rest2).toEqual(was2);
    expect(
      await q(`select public_fingerprint = public.release_schema_fingerprint('public') as now,
                      public_digests = public.release_digests('public') as digests,
                      before_digests is not null as before
                 from public.releases where id = 2`),
    ).toEqual([{ now: true, digests: true, before: true }]);

    await revertOn(service, 2);
    const {
      release_changes: _rc,
      anki_card_changes: _ac,
      release_versions: _rv,
      ...back
    } = await everythingOf('public');
    const {
      release_changes: _orc,
      anki_card_changes: _oac,
      release_versions: _orv,
      ...was
    } = original;
    expect(back).toEqual(was);
    const third = await publishNow();
    expect(third.id).toBe(3);
    // (its article goes to version 4: the 2 and the 3 were given by publications that were undone)
    expect(await q(`select version from public.notes where id = 'AP-BC-C2-08'`)).toEqual([
      { version: 4 },
    ]);
    await revertOn(service, 3);
    const {
      release_changes: _x,
      anki_card_changes: _y,
      release_versions: _z,
      ...again
    } = await everythingOf('public');
    expect(again).toEqual(was);
  });

  it('the panel says the same, page by page, with and without the migration (but the fingerprint)', async () => {
    const panel = async () => ({
      summary: await summary(),
      pages: await service<{ r: unknown }>(
        `select public.release_items($1, 'card') as r union all select public.release_items($1, 'article')
         union all select public.release_items($1, 'question') union all select public.release_items($2, 'card')
         union all select public.release_texts() union all select public.release_media()`,
        [BC, AN],
      ),
    });
    const of = async (until?: string) => {
      db = await createDatabase('content', [], until);
      await saveParts(published, everything());
      await service('select public.reset_draft()');
      await saveParts(draft, changed());
      return panel();
    };
    const old = await of(MIGRATION);
    const now = await of();
    expect(now.summary).toEqual(old.summary);
    expect(now.pages).toEqual(old.pages);
    expect((now.summary.assessments as unknown[]).length).toBeGreaterThan(0);
  });
});
