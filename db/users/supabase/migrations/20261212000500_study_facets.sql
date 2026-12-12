-- The regions and sources of a gymkana each student studies as a deck, and what was seen by region and source, so
-- the queue, the pace and the home page count only the new cards chosen (what was already seen keeps coming).
--   * assessment_settings.regions and .sources: the choice for the assessment's gymkana (an assessment has one at most),
--     by the region's tag and the source's name; null until the student makes one, which is every one.
--   * card_states.region and .source: the region and source of the card each row is of, copied from the content with
--     set_card_priorities() as its priority is (a key it does not get is left as it is); null outside a gymkana.
--   * deck_progress() gives besides `by_facet`, and home_counts() a key `facets`: the same figures by priority, of the
--     rows with a region or a source.
-- Additive: a web of before neither sends nor reads the new columns and keys.

-- At most 200 of each, every one a text of 1 to 200 characters, as card_states.region and .source. A check cannot look
-- at each element: joined with chr(31) the list has to be such texts and separators, and split again it has to give as
-- many (an empty one or one with that character would not); array_to_string() leaves nulls out, so they are looked for
-- apart. An empty list is every one, as null.
alter table public.assessment_settings
  add column regions text[] check (
    cardinality(regions) <= 200
    and array_position(regions, null) is null
    and (cardinality(regions) = 0
         or (array_to_string(regions, chr(31)) ~ '^[^\x1f]{1,200}(\x1f[^\x1f]{1,200})*$'
             and cardinality(string_to_array(array_to_string(regions, chr(31)), chr(31))) = cardinality(regions)))),
  add column sources text[] check (
    cardinality(sources) <= 200
    and array_position(sources, null) is null
    and (cardinality(sources) = 0
         or (array_to_string(sources, chr(31)) ~ '^[^\x1f]{1,200}(\x1f[^\x1f]{1,200})*$'
             and cardinality(string_to_array(array_to_string(sources, chr(31)), chr(31))) = cardinality(sources))));

alter table public.card_states
  add column region text check (char_length(region) between 1 and 200),
  add column source text check (char_length(source) between 1 and 200);

-- Only the priority, the region and the source: no log, no undo and the same updated_at, so a screen that holds the row
-- can still answer it.
create or replace function public.set_card_priorities(p jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if not public.is_allowed_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 5000 then
    raise exception 'too_large' using errcode = '22023';
  end if;
  -- Each one an object with its priority written as 1, 2 or 3: one without it, or a 2.0, is refused, not left as null.
  if exists (select from jsonb_array_elements(p) x
              where jsonb_typeof(x -> 'priority') is distinct from 'number'
                 or (x ->> 'priority') not in ('1', '2', '3')) then
    raise exception 'invalid_priority' using errcode = '22023';
  end if;
  if exists (select from jsonb_array_elements(p) x, unnest(array['region', 'source']) k
              where x ? k
                and (jsonb_typeof(x -> k) not in ('string', 'null')
                     or char_length(x ->> k) not between 1 and 200)) then
    raise exception 'invalid_facet' using errcode = '22023';
  end if;
  update public.card_states c
     set priority = (x.value ->> 'priority')::smallint,
         region = case when x.value ? 'region' then x.value ->> 'region' else c.region end,
         source = case when x.value ? 'source' then x.value ->> 'source' else c.source end
    from jsonb_array_elements(p) x
   where c.user_id = auth.uid()
     and c.note_guid = x.value ->> 'noteGuid'
     and c.ord = (x.value ->> 'ord')::smallint
     and (c.priority is distinct from (x.value ->> 'priority')::smallint
          or (x.value ? 'region' and c.region is distinct from x.value ->> 'region')
          or (x.value ? 'source' and c.source is distinct from x.value ->> 'source'));
  get diagnostics n = row_count;
  return n;
end;
$$;

drop function public.deck_progress(timestamptz);

-- Each priority's figures: element 1 is priority 1 with the rows without one, 2 and 3 the others. `by_facet`: of the
-- rows with a region or a source, [region, source, priority, seen, new cards suspended]; null without any.
create function public.deck_progress(day_start timestamptz)
returns table (
  deck_id text,
  seen integer,
  new_suspended integer,
  overdue integer,
  new_today integer,
  new_yesterday integer,
  seen_by_priority integer[],
  new_suspended_by_priority integer[],
  by_facet jsonb
)
language sql
stable
set search_path = ''
as $$
  with states as (
    select s.deck_id,
           count(*) filter (where s.phase <> 'new') as seen,
           count(*) filter (where s.phase = 'new' and s.suspended) as new_suspended,
           count(*) filter (
             where s.phase <> 'new' and s.interday and not s.suspended
               and (s.buried_until is null or s.buried_until < day_start - interval '12 hours')
               and s.due < day_start - interval '12 hours'
           ) as overdue,
           array[count(*) filter (where s.phase <> 'new' and coalesce(s.priority, 1) = 1),
                 count(*) filter (where s.phase <> 'new' and s.priority = 2),
                 count(*) filter (where s.phase <> 'new' and s.priority = 3)]::integer[] as seen_by_priority,
           array[count(*) filter (where s.phase = 'new' and s.suspended and coalesce(s.priority, 1) = 1),
                 count(*) filter (where s.phase = 'new' and s.suspended and s.priority = 2),
                 count(*) filter (where s.phase = 'new' and s.suspended and s.priority = 3)]::integer[]
             as new_suspended_by_priority
      from public.card_states s
     where s.user_id = auth.uid() and s.retired_at is null
     group by s.deck_id
  ), introduced as (
    select l.deck_id,
           count(*) filter (where l.reviewed_at >= day_start) as new_today,
           count(*) filter (where l.reviewed_at < day_start) as new_yesterday
      from public.review_log l
     where l.user_id = auth.uid()
       and l.rating is not null
       and l.queue_before = 'new'
       and l.reviewed_at >= day_start - interval '1 day'
     group by l.deck_id
  ), facets as (
    select f.deck_id,
           jsonb_agg(jsonb_build_array(f.region, f.source, f.priority, f.seen, f.new_suspended)
                     order by f.region nulls first, f.source nulls first, f.priority) as by_facet
      from (
        select s.deck_id, s.region, s.source, coalesce(s.priority, 1) as priority,
               count(*) filter (where s.phase <> 'new')::integer as seen,
               count(*) filter (where s.phase = 'new' and s.suspended)::integer as new_suspended
          from public.card_states s
         where s.user_id = auth.uid() and s.retired_at is null and (s.region is not null or s.source is not null)
         group by s.deck_id, s.region, s.source, coalesce(s.priority, 1)
      ) f
     group by f.deck_id
  )
  select coalesce(s.deck_id, i.deck_id),
         coalesce(s.seen, 0)::integer,
         coalesce(s.new_suspended, 0)::integer,
         coalesce(s.overdue, 0)::integer,
         coalesce(i.new_today, 0)::integer,
         coalesce(i.new_yesterday, 0)::integer,
         coalesce(s.seen_by_priority, '{0,0,0}'),
         coalesce(s.new_suspended_by_priority, '{0,0,0}'),
         f.by_facet
    from states s
    full join introduced i on i.deck_id = s.deck_id
    left join facets f on f.deck_id = s.deck_id;
$$;

-- `priorities`: [deck, priority, seen, new cards hidden, suspended, recall] of priorities 2 and 3 (priority 1 is the
-- deck's figures less these). `facets`: [deck, region, source, priority, seen, new cards hidden, suspended, recall] of
-- the rows with a region or a source.
create or replace function public.home_counts(p_deck_ids text[], p_until timestamptz, p_decay jsonb default '{}')
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  due_count integer;
begin
  if me is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_deck_ids is null or p_until is null or cardinality(p_deck_ids) > 5000
     or jsonb_typeof(coalesce(p_decay, '{}'::jsonb)) <> 'object'
     or octet_length(coalesce(p_decay, '{}'::jsonb)::text) > 200000 then
    raise exception 'too_large' using errcode = '22023';
  end if;
  if exists (select from jsonb_each(coalesce(p_decay, '{}'::jsonb)) e
              where jsonb_typeof(e.value) <> 'number'
                 or (e.value #>> '{}')::float8 not between 0.01 and 2) then
    raise exception 'invalid_decay' using errcode = '22023';
  end if;

  select count(*) into due_count
    from public.card_states c
   where c.user_id = me and c.deck_id = any (p_deck_ids) and c.retired_at is null
     and c.phase <> 'new' and c.due is not null and not c.suspended
     and (c.buried_until is null or c.buried_until <= now())
     and (not c.interday or c.due < p_until);
  if due_count > 20000 then
    return jsonb_build_object('decks', '[]'::jsonb, 'truncated', true);
  end if;

  return jsonb_build_object('decks', coalesce((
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
                   * (exp(ln(0.9) / (-w.decay)) - 1) + 1,
                 -w.decay))
                 filter (where c.phase <> 'new' and not c.suspended and c.stability is not null
                           and c.last_review is not null), 0)::float8 as recall,
               jsonb_agg(jsonb_build_array(c.note_guid, c.ord,
                                           case when c.phase = 'review' then 'r' when c.interday then 'd' else 'l' end,
                                           floor(extract(epoch from c.due))::bigint)
                         order by c.note_guid, c.ord)
                 filter (where c.phase <> 'new' and c.due is not null and not c.suspended
                           and (c.buried_until is null or c.buried_until <= now())
                           and (not c.interday or c.due < p_until)) as due
          from public.card_states c
          cross join lateral (
            select coalesce((coalesce(p_decay, '{}'::jsonb) ->> c.deck_id)::float8, 0.5) as decay
          ) w
         where c.user_id = me and c.deck_id = any (p_deck_ids) and c.retired_at is null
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
                     * (exp(ln(0.9) / (-w.decay)) - 1) + 1,
                   -w.decay))
                   filter (where c.phase <> 'new' and not c.suspended and c.stability is not null
                             and c.last_review is not null), 0)::float8 as recall
            from public.card_states c
            cross join lateral (
              select coalesce((coalesce(p_decay, '{}'::jsonb) ->> c.deck_id)::float8, 0.5) as decay
            ) w
           where c.user_id = me and c.deck_id = any (p_deck_ids) and c.retired_at is null and c.priority in (2, 3)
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
                     * (exp(ln(0.9) / (-w.decay)) - 1) + 1,
                   -w.decay))
                   filter (where c.phase <> 'new' and not c.suspended and c.stability is not null
                             and c.last_review is not null), 0)::float8 as recall
            from public.card_states c
            cross join lateral (
              select coalesce((coalesce(p_decay, '{}'::jsonb) ->> c.deck_id)::float8, 0.5) as decay
            ) w
           where c.user_id = me and c.deck_id = any (p_deck_ids) and c.retired_at is null
             and (c.region is not null or c.source is not null)
           group by c.deck_id, c.region, c.source, coalesce(c.priority, 1)
        ) d), '[]'::jsonb),
    'truncated', false);
end;
$$;

revoke execute on function public.deck_progress(timestamptz) from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'authenticated') then
    revoke execute on function public.deck_progress(timestamptz) from anon;
    grant execute on function public.deck_progress(timestamptz) to authenticated;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    grant execute on function public.deck_progress(timestamptz) to service_role;
  end if;
end $$;
