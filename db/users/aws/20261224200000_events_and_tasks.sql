-- What AWS keeps in the users' database instead of Cloudflare: the anonymous opens and searches, the browsers' errors, the
-- panel's results that a job leaves ready, and the one door of the scheduled tasks. In a schema of its own: only the API's
-- server role reaches it, and the copy from Supabase does not look for it there.
create schema panel;

create table panel.usage_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null,
  path text not null,
  context text not null default ''
);
create index usage_events_at on panel.usage_events (at);

create table panel.client_errors (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null,
  page text not null,
  message text not null,
  version text not null,
  os text not null,
  browser text not null,
  viewport text not null,
  phone boolean,
  stack text not null,
  account uuid
);
create index client_errors_at on panel.client_errors (at);

create table panel.admin_results (
  name text primary key,
  body jsonb not null,
  computed_at timestamptz not null default now()
);

grant usage on schema panel to service_role;
grant select, insert, update, delete on all tables in schema panel to service_role;

create function panel.record_events(p jsonb) returns void language sql set search_path to '' as $$
  insert into panel.usage_events (at, kind, path, context)
  select e.at, e.kind, e.path, e.context
    from jsonb_to_recordset(p -> 'usage') as e(at timestamptz, kind text, path text, context text);
  insert into panel.client_errors (at, kind, page, message, version, os, browser, viewport, phone, stack, account)
  select e.at, e.kind, e.page, e.message, e.version, e.os, e.browser, e.viewport, e.phone, e.stack, e.account
    from jsonb_to_recordset(p -> 'errors') as e(at timestamptz, kind text, page text, message text, version text,
         os text, browser text, viewport text, phone boolean, stack text, account uuid);
$$;

create function panel.usage_opens() returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object(
    'hourly', (select coalesce(jsonb_agg(jsonb_build_object('hour', to_char(h.hour at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                                                            'kind', h.kind, 'count', h.n) order by h.hour, h.kind), '[]')
                 from (select date_trunc('hour', e.at, 'UTC') as hour, e.kind, count(*) as n from panel.usage_events e
                        where e.at > now() - interval '31 days' group by 1, 2) h),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('kind', i.kind, 'path', i.path, 'count', i.n) order by i.n desc, i.path), '[]')
                from (select e.kind, e.path, count(*) as n from panel.usage_events e
                       where e.at > now() - interval '30 days' and e.kind in ('note', 'deck', 'quiz')
                       group by 1, 2 order by n desc, e.path limit 200) i),
    'searches', (select coalesce(jsonb_agg(jsonb_build_object('context', s.context, 'count', s.n) order by s.n desc, s.context), '[]')
                   from (select e.context, count(*) as n from panel.usage_events e
                          where e.at > now() - interval '30 days' and e.kind = 'search' group by 1) s));
$$;

create function panel.client_error_groups(days integer, max_groups integer, max_accounts integer) returns jsonb
language sql stable set search_path to '' as $$
  with recent as (
    select e.*, first_value(e.id) over (partition by e.kind, e.page, e.message, e.version order by e.at desc, e.id desc) as last_id
      from panel.client_errors e where e.at > now() - make_interval(days => client_error_groups.days)
  ), groups as (
    select r.last_id, count(*) as n, min(r.at) as first_at, max(r.at) as last_at,
           count(*) filter (where r.account is null) as anonymous, count(distinct r.account) as people
      from recent r group by r.last_id order by max(r.at) desc limit max_groups
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', l.kind, 'page', l.page, 'message', l.message, 'version', l.version, 'count', g.n,
    'firstSeen', to_char(g.first_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'lastSeen', to_char(g.last_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'os', l.os, 'browser', l.browser, 'viewport', l.viewport, 'phone', l.phone, 'stack', l.stack,
    'systems', (select coalesce(jsonb_agg(x.os), '[]') from (select r.os from recent r
                 where r.last_id = g.last_id and r.os <> '' group by 1 order by count(*) desc, 1 limit 5) x),
    'browsers', (select coalesce(jsonb_agg(x.browser), '[]') from (select r.browser from recent r
                  where r.last_id = g.last_id and r.browser <> '' group by 1 order by count(*) desc, 1 limit 5) x),
    'anonymous', g.anonymous, 'people', g.people,
    'accounts', (select coalesce(jsonb_agg(x.account), '[]') from (select r.account from recent r
                  where r.last_id = g.last_id and r.account is not null group by 1 order by count(*) desc, 1
                  limit max_accounts) x)) order by g.last_at desc), '[]')
    from groups g join panel.client_errors l on l.id = g.last_id;
$$;

create function panel.admin_result(name text) returns jsonb language sql stable set search_path to '' as $$
  select r.body from panel.admin_results r where r.name = admin_result.name;
$$;

create function panel.keep_admin_result(name text, body jsonb) returns void language sql set search_path to '' as $$
  insert into panel.admin_results as r (name, body) values (keep_admin_result.name, keep_admin_result.body)
  on conflict on constraint admin_results_pkey do update set body = excluded.body, computed_at = now();
$$;

-- As long as Cloudflare kept them.
create function panel.purge_old_events() returns jsonb language plpgsql set search_path to '' as $$
declare
  v_usage integer;
  v_errors integer;
begin
  delete from panel.usage_events where at < now() - interval '90 days';
  get diagnostics v_usage = row_count;
  delete from panel.client_errors where at < now() - interval '90 days';
  get diagnostics v_errors = row_count;
  return jsonb_build_object('usage', v_usage, 'errors', v_errors);
end;
$$;

-- The tasks pg_cron ran as the database's owner: by name, and none but these.
create function panel.run_task(task text) returns jsonb language plpgsql security definer set search_path to ''
set statement_timeout to '280s' as $$
begin
  case task
    when 'purge_deleted_accounts' then return public.purge_deleted_accounts();
    when 'anonymize_old_reports' then return public.anonymize_old_reports();
    when 'refresh_card_quality' then return public.refresh_card_quality();
    when 'refresh_usage_snapshot' then return public.refresh_usage_snapshot();
    when 'purge_old_events' then return panel.purge_old_events();
    when 'purge_old_undo' then
      perform public.purge_old_undo();
      return null;
    else raise exception 'run_task: unknown_task' using errcode = '22023';
  end case;
end;
$$;

revoke all on all functions in schema panel from public;
grant execute on all functions in schema panel to service_role;
