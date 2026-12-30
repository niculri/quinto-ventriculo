-- Require open admin sessions in admin_deck_impact and admin_studied_notes, avoid O(decks * users) in admin_deck_impact,
-- index note_guid for studied_notes, and read card_states once in home_counts.

create index if not exists card_states_note_guid_seen_idx
  on public.card_states (note_guid) where phase <> 'new';

create index if not exists card_states_deck_seen_idx
  on public.card_states (deck_id, user_id) where phase <> 'new';

create index if not exists deck_activations_deck_active_idx
  on public.deck_activations (deck_id) where active;

create or replace function public.admin_deck_impact(deck_ids text[])
returns table(deck_id text, students_seen integer, cards_seen integer, students_active integer)
language plpgsql
stable security definer
set search_path to ''
set statement_timeout to '8s'
as $function$
declare
  v_ids text[];
begin
  if not public.is_admin() or not public.token_session_open() then
    raise exception 'Solo para administradores.' using errcode = '42501';
  end if;
  if deck_ids is null or cardinality(deck_ids) > 300 then
    raise exception 'admin_deck_impact: at most 300 decks' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct v order by v), array[]::text[]) into v_ids
    from unnest(deck_ids) as v
   where v ~ '^[0-9]{1,20}$';
  return query
    with wanted as (
      select id from unnest(v_ids) as id
    ),
    seen_stats as (
      select c.deck_id, count(distinct c.user_id)::integer as seen, count(*)::integer as cards
        from public.card_states c
       where c.deck_id = any (v_ids) and c.phase <> 'new'
       group by c.deck_id
    ),
    active_stats as (
      select a.deck_id, count(*)::integer as active
        from public.deck_activations a
       where a.deck_id = any (v_ids) and a.active
       group by a.deck_id
    )
    select w.id, coalesce(s.seen, 0), coalesce(s.cards, 0), coalesce(a.active, 0)
      from wanted w
      left join seen_stats s on s.deck_id = w.id
      left join active_stats a on a.deck_id = w.id
     order by w.id;
end;
$function$;

create or replace function public.admin_studied_notes(note_guids text[])
returns table(note_guid text)
language plpgsql
stable security definer
set search_path to ''
as $function$
begin
  if not public.is_admin() or not public.token_session_open() then
    raise exception 'Solo para administradores.' using errcode = '42501';
  end if;
  return query select s.note_guid from public.studied_notes(note_guids) s;
end;
$function$;

create or replace function public.studied_notes(note_guids text[])
returns table(note_guid text)
language plpgsql
stable security definer
set search_path to ''
set statement_timeout to '8s'
as $function$
begin
  if note_guids is null or cardinality(note_guids) > 1000 then
    raise exception 'studied_notes: at most 1000 notes' using errcode = '22023';
  end if;
  return query
    with wanted as (
      select distinct v as guid from unnest(note_guids) as v where v ~ '^[\x21-\x7e]{1,64}$'
    )
    select w.guid
      from wanted w
     where exists (select 1 from public.card_states c where c.note_guid = w.guid and c.phase <> 'new')
        or w.guid in (select distinct l.note_guid from public.review_log l)
     order by w.guid;
end;
$function$;

create or replace function public.home_counts(
  p_deck_ids text[],
  p_until timestamp with time zone,
  p_decay jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
stable
set search_path to ''
as $function$
declare
  me uuid := auth.uid();
  v_decay jsonb := coalesce(p_decay, '{}'::jsonb);
  v_result jsonb;
begin
  if me is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_deck_ids is null or p_until is null or cardinality(p_deck_ids) > 5000
     or jsonb_typeof(v_decay) <> 'object'
     or octet_length(v_decay::text) > 200000 then
    raise exception 'too_large' using errcode = '22023';
  end if;
  if exists (select from jsonb_each(v_decay) e
              where jsonb_typeof(e.value) <> 'number'
                 or (e.value #>> '{}')::float8 not between 0.01 and 2) then
    raise exception 'invalid_decay' using errcode = '22023';
  end if;

  with cards as materialized (
    select c.deck_id, c.note_guid, c.ord, c.phase, c.due, c.interday, c.suspended, c.buried_until,
           c.stability, c.last_review, c.priority, c.region, c.source,
           coalesce((v_decay ->> c.deck_id)::float8, 0.5) as decay,
           (c.phase <> 'new' and c.due is not null and not c.suspended
            and (c.buried_until is null or c.buried_until <= now())
            and (not c.interday or c.due < p_until)) as is_due
      from public.card_states c
     where c.user_id = me and c.deck_id = any (p_deck_ids) and c.retired_at is null
  ),
  due_total as (
    select count(*)::integer as n from cards where is_due
  )
  select case
    when (select n from due_total) > 20000 then
      jsonb_build_object('decks', '[]'::jsonb, 'truncated', true)
    else
      jsonb_build_object(
        'decks', coalesce((
          select jsonb_agg(jsonb_build_array(d.deck_id, d.seen, d.hidden_new, d.touched, d.suspended, d.recall,
                                             coalesce(d.due, '[]'::jsonb))
                           order by d.deck_id)
            from (
              select c.deck_id,
                     count(*) filter (where c.phase <> 'new')::integer as seen,
                     count(*) filter (where c.phase = 'new'
                                        and (c.suspended or (c.buried_until is not null and c.buried_until > now())))::integer
                       as hidden_new,
                     count(distinct c.note_guid)::integer as touched,
                     count(*) filter (where c.suspended)::integer as suspended,
                     coalesce(sum(power(
                       greatest(0, extract(epoch from now() - c.last_review)) / 86400 / c.stability
                         * (exp(ln(0.9) / (-c.decay)) - 1) + 1,
                       -c.decay))
                       filter (where c.phase <> 'new' and not c.suspended and c.stability is not null
                                 and c.last_review is not null), 0)::float8 as recall,
                     jsonb_agg(jsonb_build_array(c.note_guid, c.ord,
                                                 case when c.phase = 'review' then 'r' when c.interday then 'd' else 'l' end,
                                                 floor(extract(epoch from c.due))::bigint)
                               order by c.note_guid, c.ord)
                       filter (where c.is_due) as due
                from cards c
               group by c.deck_id
            ) d), '[]'::jsonb),
        'priorities', coalesce((
          select jsonb_agg(jsonb_build_array(d.deck_id, d.priority, d.seen, d.hidden_new, d.suspended, d.recall)
                           order by d.deck_id, d.priority)
            from (
              select c.deck_id, c.priority,
                     count(*) filter (where c.phase <> 'new')::integer as seen,
                     count(*) filter (where c.phase = 'new'
                                        and (c.suspended or (c.buried_until is not null and c.buried_until > now())))::integer
                       as hidden_new,
                     count(*) filter (where c.suspended)::integer as suspended,
                     coalesce(sum(power(
                       greatest(0, extract(epoch from now() - c.last_review)) / 86400 / c.stability
                         * (exp(ln(0.9) / (-c.decay)) - 1) + 1,
                       -c.decay))
                       filter (where c.phase <> 'new' and not c.suspended and c.stability is not null
                                 and c.last_review is not null), 0)::float8 as recall
                from cards c
               where c.priority in (2, 3)
               group by c.deck_id, c.priority
            ) d), '[]'::jsonb),
        'facets', coalesce((
          select jsonb_agg(jsonb_build_array(d.deck_id, d.region, d.source, d.priority, d.seen, d.hidden_new, d.suspended,
                                             d.recall)
                           order by d.deck_id, d.region nulls first, d.source nulls first, d.priority)
            from (
              select c.deck_id, c.region, c.source, coalesce(c.priority, 1) as priority,
                     count(*) filter (where c.phase <> 'new')::integer as seen,
                     count(*) filter (where c.phase = 'new'
                                        and (c.suspended or (c.buried_until is not null and c.buried_until > now())))::integer
                       as hidden_new,
                     count(*) filter (where c.suspended)::integer as suspended,
                     coalesce(sum(power(
                       greatest(0, extract(epoch from now() - c.last_review)) / 86400 / c.stability
                         * (exp(ln(0.9) / (-c.decay)) - 1) + 1,
                       -c.decay))
                       filter (where c.phase <> 'new' and not c.suspended and c.stability is not null
                                 and c.last_review is not null), 0)::float8 as recall
                from cards c
               where c.region is not null or c.source is not null
               group by c.deck_id, c.region, c.source, coalesce(c.priority, 1)
            ) d), '[]'::jsonb),
        'truncated', false)
  end into v_result;

  return v_result;
end;
$function$;
