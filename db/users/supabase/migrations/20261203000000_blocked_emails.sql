-- The block list: an account that is here never enters, whether the site is open to the whole domain or it is invited.
-- Additive. is_invited() is the one place that decides who enters (is_allowed_user(), access_status(), is_admin() and
-- the sign-up hook all go through it), so it is the only one that learns about the list. The hook's refusal of an
-- @ug.uchile.cl account says neither «invited» nor «blocked» and carries a code the web recognizes,
-- `qv-account-refused`. access_report() adds the blocked and leaves them out of the accounts without an invitation, and
-- the download of one's data brings their row. An administrator is never blocked: the site owner takes the role away
-- first; and nobody blocked is named one (admin_set_admin()). Opening the site to the domain stays a manual change of
-- access_settings.
-- No backslash escapes inside a string (the Supabase connector turns them into the character).

-- 1. The list -------------------------------------------------------------------------------------------------------

create table public.blocked_emails (
  email text primary key
    constraint blocked_emails_email_check check (email = lower(trim(email)) and public.is_allowed_email(email)),
  reason text constraint blocked_emails_reason check (char_length(reason) <= 200),
  blocked_by text not null constraint blocked_emails_blocked_by check (char_length(blocked_by) between 1 and 100),
  blocked_at timestamptz not null default now()
);

-- Only through the functions below: no policy, no grant to a signed-in student.
alter table public.blocked_emails enable row level security;
revoke all on public.blocked_emails from public, anon, authenticated;

-- 2. Who enters --------------------------------------------------------------------------------------------------------

create or replace function public.is_invited(email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_allowed_email(email)
     and not exists (select 1 from public.blocked_emails b where b.email = lower(trim(is_invited.email)))
     and (
       coalesce((select s.open_to_domain from public.access_settings s), false)
       or exists (select 1 from public.invited_emails i where i.email = lower(trim(is_invited.email)))
     );
$$;

create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  if public.is_invited(event -> 'user' ->> 'email') then
    return '{}'::jsonb;
  end if;
  if public.is_allowed_email(event -> 'user' ->> 'email') then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Tu cuenta no puede entrar a El Quinto Ventrículo. '
                   || 'Si crees que es un error, escribe a contacto@quintoventriculo.cl. (qv-account-refused)'));
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'El Quinto Ventrículo es solo para cuentas @ug.uchile.cl.'));
end;
$$;

-- 3. Blocking and unblocking -------------------------------------------------------------------------------------------

-- { "emails": [...], "reason": "…" (optional), "by": "…" }, at most 500. Their sessions close; their account, progress
-- and invitation stay, so unblocking gives back what they had.
-- → { "blocked": [...], "already": [...], "rejected": [{ "email", "reason" }], "kept_admins": [...],
--     "sessions_closed": n }
--   `rejected` with the reasons of invite_emails(): 'empty', 'domain', 'invalid', 'repeated'.
create function public.block_emails(p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(trim(p ->> 'reason'), '');
  v_by text := nullif(trim(p ->> 'by'), '');
  v_item jsonb;
  v_email text;
  v_seen text[] := '{}';
  v_blocked text[] := '{}';
  v_already text[] := '{}';
  v_kept text[] := '{}';
  v_rejected jsonb := '[]'::jsonb;
  v_rows integer;
  v_users uuid[];
  v_sessions integer;
begin
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p -> 'emails') is distinct from 'array' then
    raise exception 'block_emails: expected { "emails": [...], "by": "…" }' using errcode = '22023';
  end if;
  if jsonb_array_length(p -> 'emails') > 500 then
    raise exception 'block_emails: at most 500 emails per call' using errcode = '22023';
  end if;
  if v_by is null or char_length(v_by) > 100 then
    raise exception 'block_emails: "by" is required (who blocks, up to 100 characters)' using errcode = '22023';
  end if;
  if char_length(v_reason) > 200 then
    raise exception 'block_emails: "reason" has at most 200 characters' using errcode = '22023';
  end if;

  for v_item in select e from jsonb_array_elements(p -> 'emails') as e loop
    if jsonb_typeof(v_item) <> 'string' then
      v_rejected := v_rejected || jsonb_build_array(jsonb_build_object('email', v_item::text, 'reason', 'invalid'));
      continue;
    end if;
    v_email := public.normalize_invite_email(v_item #>> '{}');
    if v_email = '' then
      v_rejected := v_rejected || jsonb_build_array(jsonb_build_object('email', v_item #>> '{}', 'reason', 'empty'));
    elsif not public.is_allowed_email(v_email) then
      v_rejected := v_rejected || jsonb_build_array(jsonb_build_object('email', v_email, 'reason', 'domain'));
    elsif v_email !~ '^[a-z0-9._%+-]+@ug[.]uchile[.]cl$' then
      v_rejected := v_rejected || jsonb_build_array(jsonb_build_object('email', v_email, 'reason', 'invalid'));
    elsif v_email = any(v_seen) then
      v_rejected := v_rejected || jsonb_build_array(jsonb_build_object('email', v_email, 'reason', 'repeated'));
    elsif exists (select 1 from public.admin_emails a where a.email = v_email) then
      v_seen := v_seen || v_email;
      v_kept := v_kept || v_email;
    else
      v_seen := v_seen || v_email;
      insert into public.blocked_emails (email, reason, blocked_by)
      values (v_email, v_reason, v_by)
      on conflict (email) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows = 1 then
        v_blocked := v_blocked || v_email;
      else
        v_already := v_already || v_email;
      end if;
    end if;
  end loop;

  -- The sessions of everybody now on the list, also those blocked before (a session opened while it was being blocked).
  select coalesce(array_agg(u.id), '{}') into v_users
    from auth.users u where lower(u.email) = any (v_blocked || v_already);
  delete from auth.refresh_tokens r where r.user_id = any (array(select x::text from unnest(v_users) as x));
  delete from auth.sessions s where s.user_id = any (v_users);
  get diagnostics v_sessions = row_count;

  return jsonb_build_object(
    'blocked', to_jsonb(v_blocked),
    'already', to_jsonb(v_already),
    'rejected', v_rejected,
    'kept_admins', to_jsonb(v_kept),
    'sessions_closed', v_sessions);
end;
$$;

-- { "emails": [...] }, at most 500. → { "unblocked": [...], "not_blocked": [...] }
create function public.unblock_emails(p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_asked text[];
  v_unblocked text[];
begin
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p -> 'emails') is distinct from 'array' then
    raise exception 'unblock_emails: expected { "emails": [...] }' using errcode = '22023';
  end if;
  if jsonb_array_length(p -> 'emails') > 500 then
    raise exception 'unblock_emails: at most 500 emails per call' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct public.normalize_invite_email(e #>> '{}')), '{}') into v_asked
    from jsonb_array_elements(p -> 'emails') as e
   where jsonb_typeof(e) = 'string' and public.normalize_invite_email(e #>> '{}') <> '';

  with gone as (
    delete from public.blocked_emails b where b.email = any (v_asked) returning b.email
  )
  select coalesce(array_agg(g.email order by g.email), '{}') into v_unblocked from gone g;

  return jsonb_build_object(
    'unblocked', to_jsonb(v_unblocked),
    'not_blocked', to_jsonb(array(select a from unnest(v_asked) as a where a <> all (v_unblocked) order by a)));
end;
$$;

-- The panel's: an administrator with an open session, who is the one who blocks.
-- Errors: 'session_closed' (28000), 'admin_only' (42501), and those of block_emails() and unblock_emails().
create function public.admin_block_emails(p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_by text := public.require_admin_session();
begin
  if jsonb_typeof(p) is distinct from 'object' then
    raise exception 'admin_block_emails: expected { "emails": [...] }' using errcode = '22023';
  end if;
  return public.block_emails(jsonb_build_object('emails', p -> 'emails', 'reason', p -> 'reason', 'by', v_by));
end;
$$;

create function public.admin_unblock_emails(p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.require_admin_session();
  if jsonb_typeof(p) is distinct from 'object' then
    raise exception 'admin_unblock_emails: expected { "emails": [...] }' using errcode = '22023';
  end if;
  return public.unblock_emails(jsonb_build_object('emails', p -> 'emails'));
end;
$$;

revoke execute on function public.block_emails(jsonb), public.unblock_emails(jsonb) from public, anon, authenticated;
grant execute on function public.block_emails(jsonb), public.unblock_emails(jsonb) to service_role;
revoke execute on function public.admin_block_emails(jsonb), public.admin_unblock_emails(jsonb) from public, anon;
grant execute on function public.admin_block_emails(jsonb), public.admin_unblock_emails(jsonb) to authenticated;

-- 4. The report -------------------------------------------------------------------------------------------------------

-- As in 20261127000100_last_seen.sql, with `blocked` and without the blocked among the accounts without an invitation.
create or replace function public.access_report()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'open_to_domain', coalesce((select s.open_to_domain from public.access_settings s), false),
    'lists', coalesce((
      select jsonb_agg(jsonb_build_object('list', l.list, 'invited', l.invited, 'with_account', l.with_account)
                       order by l.list)
        from (select i.list, count(*) as invited, count(u.id) as with_account
                from public.invited_emails i
                left join auth.users u on lower(u.email) = i.email
               group by i.list) l), '[]'::jsonb),
    'invited', coalesce((
      select jsonb_agg(jsonb_build_object(
               'email', i.email,
               'list', i.list,
               'note', i.note,
               'invited_by', i.invited_by,
               'invited_at', i.invited_at,
               'admin', exists (select 1 from public.admin_emails a where a.email = i.email),
               'has_account', u.id is not null,
               'last_sign_in_at', u.last_sign_in_at,
               'last_seen_at', seen.at)
             order by i.list, i.email)
        from public.invited_emails i
        left join auth.users u on lower(u.email) = i.email
        left join lateral (
          select greatest(u.last_sign_in_at, max(s.updated_at), max(s.refreshed_at) at time zone 'UTC') as at
            from auth.sessions s
           where s.user_id = u.id) seen on true), '[]'::jsonb),
    'accounts_without_invite', coalesce((
      select jsonb_agg(jsonb_build_object(
               'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
               'last_seen_at', seen.at)
             order by u.email)
        from auth.users u
        left join lateral (
          select greatest(u.last_sign_in_at, max(s.updated_at), max(s.refreshed_at) at time zone 'UTC') as at
            from auth.sessions s
           where s.user_id = u.id) seen on true
       where not exists (select 1 from public.invited_emails i where i.email = lower(u.email))
         and not exists (select 1 from public.blocked_emails b where b.email = lower(u.email))), '[]'::jsonb),
    'blocked', coalesce((
      select jsonb_agg(jsonb_build_object(
               'email', b.email,
               'reason', b.reason,
               'blocked_by', b.blocked_by,
               'blocked_at', b.blocked_at,
               'has_account', exists (select 1 from auth.users u where lower(u.email) = b.email))
             order by b.email)
        from public.blocked_emails b), '[]'::jsonb));
$$;

-- 5. The download ------------------------------------------------------------------------------------------------------

-- The same as 20261129000000_news_seen.sql, with blocked_emails.
create or replace function public.export_my_data()
returns json
language plpgsql
stable
security definer
set search_path = ''
set statement_timeout = '30s'
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
begin
  if v_user is null or not public.token_session_open() then
    raise exception 'session_closed' using errcode = '28000';
  end if;
  select lower(trim(u.email)) into v_email from auth.users u where u.id = v_user;
  return json_build_object(
    'site', 'El Quinto Ventrículo',
    'format', 1,
    'exported_at', now(),
    'user_id', v_user,
    'account', (select json_build_object(
                  'email', u.email,
                  'created_at', u.created_at,
                  'last_sign_in_at', u.last_sign_in_at,
                  'google', u.raw_user_meta_data)
                  from auth.users u where u.id = v_user),
    'identities', coalesce((select json_agg(json_build_object(
                    'provider', i.provider,
                    'email', i.email,
                    'data', i.identity_data,
                    'created_at', i.created_at,
                    'last_sign_in_at', i.last_sign_in_at) order by i.created_at)
                    from auth.identities i where i.user_id = v_user), '[]'::json),
    'sessions', coalesce((select json_agg(json_build_object(
                  'created_at', s.created_at,
                  'updated_at', s.updated_at,
                  'refreshed_at', s.refreshed_at,
                  'not_after', s.not_after,
                  'user_agent', s.user_agent,
                  'ip', s.ip) order by s.created_at)
                  from auth.sessions s where s.user_id = v_user), '[]'::json),
    'tables', json_build_object(
      'profiles', coalesce((select json_agg(t) from public.profiles t where t.id = v_user), '[]'::json),
      'invited_emails', coalesce((select json_agg(t) from public.invited_emails t where t.email = v_email), '[]'::json),
      'admin_emails', coalesce((select json_agg(t) from public.admin_emails t where t.email = v_email), '[]'::json),
      'legal_acceptances', coalesce((select json_agg(t order by t.accepted_at)
        from public.legal_acceptances t where t.user_id = v_user), '[]'::json),
      'account_deletions', coalesce((select json_agg(t) from public.account_deletions t where t.user_id = v_user), '[]'::json),
      'study_preferences', coalesce((select json_agg(t) from public.study_preferences t where t.user_id = v_user), '[]'::json),
      'user_presets', coalesce((select json_agg(t order by t.created_at)
        from public.user_presets t where t.user_id = v_user), '[]'::json),
      'deck_settings', coalesce((select json_agg(t order by t.deck_id)
        from public.deck_settings t where t.user_id = v_user), '[]'::json),
      'deck_activations', coalesce((select json_agg(t order by t.deck_id)
        from public.deck_activations t where t.user_id = v_user), '[]'::json),
      'assessment_settings', coalesce((select json_agg(t order by t.deck_id)
        from public.assessment_settings t where t.user_id = v_user), '[]'::json),
      'card_states', coalesce((select json_agg(t order by t.note_guid, t.ord)
        from public.card_states t where t.user_id = v_user), '[]'::json),
      'card_sync', coalesce((select json_agg(t) from public.card_sync t where t.user_id = v_user), '[]'::json),
      'review_log', coalesce((select json_agg(t order by t.id)
        from public.review_log t where t.user_id = v_user), '[]'::json),
      'review_undo', coalesce((select json_agg(t order by t.log_id)
        from public.review_undo t where t.user_id = v_user), '[]'::json),
      'study_days', coalesce((select json_agg(t order by t.day, t.deck_id)
        from public.study_days t where t.user_id = v_user), '[]'::json),
      'quiz_rounds', coalesce((select json_agg(t order by t.started_at)
        from public.quiz_rounds t where t.user_id = v_user), '[]'::json),
      'quiz_answers', coalesce((select json_agg(t order by t.answered_at, t.position)
        from public.quiz_answers t where t.user_id = v_user), '[]'::json),
      'quiz_progress', coalesce((select json_agg(t order by t.quiz_id, t.section_id)
        from public.quiz_progress t where t.user_id = v_user), '[]'::json),
      'readings', coalesce((select json_agg(t order by t.note_id)
        from public.readings t where t.user_id = v_user), '[]'::json),
      'content_reports', coalesce((select json_agg(json_build_object(
          'id', t.id, 'target_kind', t.target_kind, 'target_id', t.target_id, 'target_code', t.target_code,
          'target_version', t.target_version, 'location', t.location, 'category', t.category, 'comment', t.comment,
          'created_at', t.created_at,
          'resolution', (select json_build_object('status', x.status, 'note', x.public_note,
                                                  'fixed_version', x.fixed_version, 'resolved_at', x.resolved_at)
                           from public.report_resolutions x where x.id = t.resolution_id))
          order by t.created_at)
        from public.content_reports t where t.user_id = v_user), '[]'::json),
      'report_blocks', coalesce((select json_agg(t) from public.report_blocks t where t.user_id = v_user), '[]'::json),
      'user_quotas', coalesce((select json_agg(t) from public.user_quotas t where t.user_id = v_user), '[]'::json),
      'news_reads', coalesce((select json_agg(t) from public.news_reads t where t.user_id = v_user), '[]'::json),
      'blocked_emails', coalesce((select json_agg(t) from public.blocked_emails t where t.email = v_email), '[]'::json)));
end;
$$;

-- 6. Naming administrators -----------------------------------------------------------------------------------------------

-- As in 20261116000000_admin_owner.sql, and 'account_blocked' (P0002) to name someone on the block list: an
-- administrator is never blocked, so that unblocking never brings back an administrator nobody chose then.
create or replace function public.admin_set_admin(p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_by text := public.require_admin_session();
  v_email text;
  v_admin boolean;
  v_rows integer;
begin
  if not public.caller_is_owner() then
    raise exception 'owner_only' using errcode = '42501';
  end if;
  if jsonb_typeof(p) is distinct from 'object'
     or jsonb_typeof(p -> 'email') is distinct from 'string'
     or jsonb_typeof(p -> 'admin') is distinct from 'boolean' then
    raise exception 'admin_set_admin: expected { "email": "…", "admin": true | false }' using errcode = '22023';
  end if;
  v_email := public.normalize_invite_email(p ->> 'email');
  v_admin := (p ->> 'admin')::boolean;
  if v_email = '' then
    raise exception 'admin_set_admin: expected { "email": "…", "admin": true | false }' using errcode = '22023';
  end if;

  if v_admin then
    if not exists (select 1 from public.invited_emails i where i.email = v_email) then
      raise exception 'not_invited' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.blocked_emails b where b.email = v_email) then
      raise exception 'account_blocked' using errcode = 'P0002';
    end if;
    insert into public.admin_emails (email, note, added_by)
    values (v_email, null, v_by)
    on conflict (email) do nothing;
    get diagnostics v_rows = row_count;
  else
    if exists (select 1 from public.admin_emails a where a.email = v_email and a.owner) then
      raise exception 'owner_stays' using errcode = '42501';
    end if;
    delete from public.admin_emails a where a.email = v_email and not a.owner;
    get diagnostics v_rows = row_count;
  end if;

  return jsonb_build_object('email', v_email, 'admin', v_admin, 'changed', v_rows = 1);
end;
$$;

-- create or replace keeps its grants; said again so that this file reads alone.
revoke execute on function public.admin_set_admin(jsonb) from public, anon;
grant execute on function public.admin_set_admin(jsonb) to authenticated;
