-- A card published with another guid takes the progress of the one it was (`to` in each change of the content).

-- With progress in both, the one studied last stays: the reviews of the two are kept either way.
create function public.pass_card(whose uuid, change jsonb) returns integer
language plpgsql set search_path = '' as $$
declare
  old_guid constant text := change ->> 'noteGuid';
  old_ord constant smallint := (change ->> 'ord')::smallint;
  new_guid constant text := change -> 'to' ->> 'noteGuid';
  new_ord constant smallint := (change -> 'to' ->> 'ord')::smallint;
  new_deck constant text := change -> 'to' ->> 'deckId';
  old public.card_states%rowtype;
  there public.card_states%rowtype;
begin
  select * into old from public.card_states s where s.user_id = whose and s.note_guid = old_guid and s.ord = old_ord;
  if not found then return 0; end if;
  select * into there from public.card_states s where s.user_id = whose and s.note_guid = new_guid and s.ord = new_ord;
  if found then
    if coalesce(there.last_review, '-infinity') >= coalesce(old.last_review, '-infinity') then
      delete from public.card_states s where s.user_id = whose and s.note_guid = old_guid and s.ord = old_ord;
      return 1;
    end if;
    delete from public.card_states s where s.user_id = whose and s.note_guid = new_guid and s.ord = new_ord;
  end if;
  update public.card_states s set
    note_guid = new_guid, ord = new_ord, deck_id = coalesce(new_deck, s.deck_id),
    retired_at = case when new_deck is null then coalesce(s.retired_at, now()) end
   where s.user_id = whose and s.note_guid = old_guid and s.ord = old_ord;
  return 1;
end $$;
revoke all on function public.pass_card(uuid, jsonb) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.reconcile_cards(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := auth.uid();
  since bigint;
  up_to bigint;
  stored bigint;
  repair bigint;
  passed jsonb;
  changed integer := 0;
  used integer;
  today date := (now() at time zone 'UTC')::date;
begin
  if me is null or not public.is_allowed_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if octet_length(p::text) > 400000
     or (jsonb_typeof(p -> 'changes') = 'array' and jsonb_array_length(p -> 'changes') > 2000) then
    raise exception 'too_large' using errcode = '22023';
  end if;
  if jsonb_typeof(p -> 'changes') is distinct from 'array'
     or jsonb_typeof(p -> 'since') is distinct from 'number'
     or jsonb_typeof(p -> 'upTo') is distinct from 'number'
     or exists (select from jsonb_array_elements(p -> 'changes') e
                 where jsonb_typeof(e) <> 'object' or not (e ? 'noteGuid' and e ? 'ord' and e ? 'deckId')) then
    raise exception 'invalid_changes' using errcode = '22023';
  end if;
  since := (p ->> 'since')::bigint;
  up_to := (p ->> 'upTo')::bigint;

  perform public.lock_user_study();
  select s.synced_to, s.repair_from into stored, repair from public.card_sync s where s.user_id = me;
  if coalesce(repair, stored, 0) <> since then
    return jsonb_build_object('applied', false, 'syncedTo', coalesce(repair, stored, 0), 'changed', 0);
  end if;

  update public.card_states s set
    deck_id = coalesce(c.deck_id, s.deck_id),
    retired_at = case when c.deck_id is null then coalesce(s.retired_at, now()) end
    from (select e ->> 'noteGuid' as note_guid, (e ->> 'ord')::smallint as ord, e ->> 'deckId' as deck_id
            from jsonb_array_elements(p -> 'changes') e) c
   where s.user_id = me and s.note_guid = c.note_guid and s.ord = c.ord
     and (s.deck_id is distinct from coalesce(c.deck_id, s.deck_id)
          or (s.retired_at is null) <> (c.deck_id is not null));
  get diagnostics changed = row_count;
  -- In order: a card may have gone to another, and that one to a third.
  for passed in select c.e from jsonb_array_elements(p -> 'changes') with ordinality as c (e, i) where c.e ? 'to' order by c.i loop
    changed := changed + public.pass_card(me, passed);
  end loop;

  insert into public.user_quotas as q (user_id, day, changes_today) values (me, today, changed + 1)
  on conflict (user_id) do update set
    changes_today = case when q.day = today then q.changes_today + changed + 1 else changed + 1 end,
    day = today
  returning q.changes_today into used;
  if used > 50000 then
    raise exception 'quota_exceeded' using errcode = 'P0001', detail = 'changes';
  end if;

  if repair is not null and up_to < stored then
    -- Repairing, and not yet at synced_to: from here, the next page.
    update public.card_sync set repair_from = up_to, updated_at = now() where user_id = me;
  else
    insert into public.card_sync as k (user_id, synced_to, updated_at) values (me, up_to, now())
    on conflict (user_id) do update set synced_to = excluded.synced_to, repair_from = null, updated_at = now();
  end if;
  return jsonb_build_object('applied', true, 'syncedTo', up_to, 'changed', changed);
end;
$function$;
