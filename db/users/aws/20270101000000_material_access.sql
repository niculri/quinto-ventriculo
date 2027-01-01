-- Tracks per-student material download counts and flags unusual activity for Administration → Uso (C12).
create table panel.material_access (
  day date not null,
  user_id uuid not null,
  kind text not null,
  hits integer not null default 0,
  last_at timestamptz not null default now(),
  primary key (day, user_id, kind)
);
create index material_access_day_idx on panel.material_access (day desc);

grant select, insert, update, delete on panel.material_access to service_role;

create or replace function panel.record_events(p jsonb) returns void language sql set search_path to '' as $$
  insert into panel.usage_events (at, kind, path, context)
  select e.at, e.kind, e.path, e.context
    from jsonb_to_recordset(coalesce(p -> 'usage', '[]'::jsonb)) as e(at timestamptz, kind text, path text, context text);
  insert into panel.client_errors (at, kind, page, message, version, os, browser, viewport, phone, stack, account)
  select e.at, e.kind, e.page, e.message, e.version, e.os, e.browser, e.viewport, e.phone, e.stack, e.account
    from jsonb_to_recordset(coalesce(p -> 'errors', '[]'::jsonb)) as e(at timestamptz, kind text, page text, message text, version text,
         os text, browser text, viewport text, phone boolean, stack text, account uuid);
  insert into panel.material_access (day, user_id, kind, hits, last_at)
  select (e.at at time zone 'America/Santiago')::date, e.user_id, e.kind, count(*)::integer, max(e.at)
    from jsonb_to_recordset(coalesce(p -> 'access', '[]'::jsonb)) as e(at timestamptz, user_id uuid, kind text)
   group by 1, 2, 3
  on conflict (day, user_id, kind) do update
    set hits = panel.material_access.hits + excluded.hits,
        last_at = greatest(panel.material_access.last_at, excluded.last_at);
  delete from panel.material_access where day < (now() at time zone 'America/Santiago')::date - 31;
$$;

create or replace function panel.access_audit() returns jsonb language sql stable security definer set search_path to '' as $$
  with bounds as (
    select (now() at time zone 'America/Santiago')::date as today
  ), per_user as (
    select m.user_id,
           coalesce(u.email, '—') as email,
           coalesce(sum(m.hits) filter (where m.day = b.today), 0)::integer as today,
           coalesce(sum(m.hits), 0)::integer as last7d,
           coalesce(sum(m.hits) filter (where m.kind = 'note'), 0)::integer as notes,
           coalesce(sum(m.hits) filter (where m.kind = 'deck'), 0)::integer as decks,
           coalesce(sum(m.hits) filter (where m.kind = 'card'), 0)::integer as cards,
           coalesce(sum(m.hits) filter (where m.kind = 'quiz'), 0)::integer as quizzes,
           coalesce(sum(m.hits) filter (where m.kind = 'plate'), 0)::integer as plates,
           coalesce(sum(m.hits) filter (where m.kind = 'media'), 0)::integer as media,
           max(m.last_at) as last_at
      from panel.material_access m
      cross join bounds b
      left join auth.users u on u.id = m.user_id
     where m.day >= b.today - 6
     group by m.user_id, u.email
  ), scored as (
    select p.*, (p.today >= 120 or p.last7d >= 500) as flagged
      from per_user p
  )
  select jsonb_build_object(
    'generatedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'thresholds', jsonb_build_object('daily', 120, 'weekly', 500),
    'flagged', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'userId', s.user_id, 'email', s.email, 'today', s.today, 'last7d', s.last7d,
        'notes', s.notes, 'decks', s.decks, 'cards', s.cards, 'quizzes', s.quizzes,
        'plates', s.plates, 'media', s.media,
        'lastAt', to_char(s.last_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'flagged', s.flagged
      ) order by s.today desc, s.last7d desc), '[]')
        from scored s where s.flagged
    ),
    'top', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'userId', t.user_id, 'email', t.email, 'today', t.today, 'last7d', t.last7d,
        'notes', t.notes, 'decks', t.decks, 'cards', t.cards, 'quizzes', t.quizzes,
        'plates', t.plates, 'media', t.media,
        'lastAt', to_char(t.last_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'flagged', t.flagged
      ) order by t.last7d desc, t.last_at desc), '[]')
        from (select * from scored order by last7d desc, last_at desc limit 20) t
    )
  );
$$;

revoke all on function panel.access_audit() from public;
grant execute on function panel.access_audit() to service_role;
