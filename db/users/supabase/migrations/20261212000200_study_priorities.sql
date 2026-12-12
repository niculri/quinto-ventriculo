-- Group S of the audit's phase 1 (QV-F001, FEA-02): each student chooses which priorities of an assessment to study,
-- and that choice counts for the queue, the pace, the final review and the counts.
--   * assessment_settings.priorities: the choice, null until the student makes one. Without it the web studies 1 and 2,
--     or all three in an assessment with cards only of 3, following the content: saving the number or the date of an
--     assessment saves no choice. include_extras stays for the webs of before, which still read it.
--   * card_states.priority: the priority of the card each row is of, so the counts can split what was seen without the
--     content. The web writes it with set_card_priorities() when it reads a deck and a row's differs from its card's;
--     a row without one counts as priority 1, as a card without one does.
--   * deck_progress() and home_counts() give besides what they gave the same figures by priority. deck_progress()
--     changes its columns, so it is dropped and made again with the same privileges; home_counts() adds a key.
-- Additive: a web of before neither sends nor reads the new columns and keys.

alter table public.assessment_settings
  add column priorities smallint[]
    check (cardinality(priorities) between 1 and 3 and priorities <@ '{1,2,3}'::smallint[]);

alter table public.card_states
  add column priority smallint check (priority between 1 and 3);

-- Only the priority: no log, no undo and the same updated_at, so a screen that holds the row can still answer it.
create function public.set_card_priorities(p jsonb)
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
  update public.card_states c
     set priority = (x.value ->> 'priority')::smallint
    from jsonb_array_elements(p) x
   where c.user_id = auth.uid()
     and c.note_guid = x.value ->> 'noteGuid'
     and c.ord = (x.value ->> 'ord')::smallint
     and c.priority is distinct from (x.value ->> 'priority')::smallint;
  get diagnostics n = row_count;
  return n;
end;
$$;

drop function public.deck_progress(timestamptz);

-- Each priority's figures: element 1 is priority 1 with the rows without one, 2 and 3 the others.
create function public.deck_progress(day_start timestamptz)
returns table (
  deck_id text,
  seen integer,
  new_suspended integer,
  overdue integer,
  new_today integer,
  new_yesterday integer,
  seen_by_priority integer[],
  new_suspended_by_priority integer[]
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
  )
  select coalesce(s.deck_id, i.deck_id),
         coalesce(s.seen, 0)::integer,
         coalesce(s.new_suspended, 0)::integer,
         coalesce(s.overdue, 0)::integer,
         coalesce(i.new_today, 0)::integer,
         coalesce(i.new_yesterday, 0)::integer,
         coalesce(s.seen_by_priority, '{0,0,0}'),
         coalesce(s.new_suspended_by_priority, '{0,0,0}')
    from states s
    full join introduced i on i.deck_id = s.deck_id;
$$;

-- `priorities`: [deck, priority, seen, new cards hidden, suspended, recall] of priorities 2 and 3 (priority 1 is the
-- deck's figures less these).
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
    'truncated', false);
end;
$$;

revoke execute on function public.set_card_priorities(jsonb), public.deck_progress(timestamptz) from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'authenticated') then
    revoke execute on function public.set_card_priorities(jsonb), public.deck_progress(timestamptz) from anon;
    grant execute on function public.set_card_priorities(jsonb), public.deck_progress(timestamptz) to authenticated;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    grant execute on function public.set_card_priorities(jsonb), public.deck_progress(timestamptz) to service_role;
  end if;
end $$;
