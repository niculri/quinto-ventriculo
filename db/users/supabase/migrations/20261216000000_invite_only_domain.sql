-- A few teachers' @uchile.cl accounts may enter, only by invitation: opening the site to the domain still means
-- @ug.uchile.cl alone. Temporary; to take it back, the same three functions without uchile.cl.
create or replace function public.is_allowed_email(email text)
 returns boolean
 language sql
 immutable
 set search_path to ''
as $function$
  select coalesce(
    array_length(string_to_array(lower(trim(email)), '@'), 1) = 2
      and split_part(lower(trim(email)), '@', 1) <> ''
      and split_part(lower(trim(email)), '@', 2) in ('ug.uchile.cl', 'uchile.cl'),
    false);
$function$;

create or replace function public.is_invited(email text)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
  select public.is_allowed_email(email)
     and not exists (select 1 from public.blocked_emails b where b.email = lower(trim(is_invited.email)))
     and (
       (coalesce((select s.open_to_domain from public.access_settings s), false)
          and split_part(lower(trim(is_invited.email)), '@', 2) = 'ug.uchile.cl')
       or exists (select 1 from public.invited_emails i where i.email = lower(trim(is_invited.email)))
     );
$function$;

CREATE OR REPLACE FUNCTION public.invite_emails(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_list text := trim(p ->> 'list');
  v_note text := nullif(trim(p ->> 'note'), '');
  v_by text := nullif(trim(p ->> 'by'), '');
  v_item jsonb;
  v_email text;
  v_seen text[] := '{}';
  v_added text[] := '{}';
  v_already text[] := '{}';
  v_rejected jsonb := '[]'::jsonb;
  v_rows integer;
begin
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p -> 'emails') is distinct from 'array' then
    raise exception 'invite_emails: expected { "emails": [...], "list": "…", "by": "…" }' using errcode = '22023';
  end if;
  if jsonb_array_length(p -> 'emails') > 500 then
    raise exception 'invite_emails: at most 500 emails per call' using errcode = '22023';
  end if;
  if v_list is null or char_length(v_list) not between 1 and 60 then
    raise exception 'invite_emails: "list" is required (1 to 60 characters)' using errcode = '22023';
  end if;
  if v_by is null or char_length(v_by) > 100 then
    raise exception 'invite_emails: "by" is required (who loads the list, up to 100 characters)'
      using errcode = '22023';
  end if;
  if char_length(v_note) > 200 then
    raise exception 'invite_emails: "note" has at most 200 characters' using errcode = '22023';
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
    elsif v_email !~ '^[a-z0-9._%+-]+@(ug\.)?uchile\.cl$' then
      v_rejected := v_rejected || jsonb_build_array(jsonb_build_object('email', v_email, 'reason', 'invalid'));
    elsif v_email = any(v_seen) then
      v_rejected := v_rejected || jsonb_build_array(jsonb_build_object('email', v_email, 'reason', 'repeated'));
    else
      v_seen := v_seen || v_email;
      insert into public.invited_emails (email, list, note, invited_by)
      values (v_email, v_list, v_note, v_by)
      on conflict (email) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows = 1 then
        v_added := v_added || v_email;
      else
        v_already := v_already || v_email;
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'added', cardinality(v_added),
    'already', cardinality(v_already),
    'rejected', v_rejected,
    'added_emails', to_jsonb(v_added),
    'already_emails', to_jsonb(v_already));
end;
$function$;
