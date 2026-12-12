-- Group S of the audit's phase 1 (QV-F001, FEA-02): the student chooses which priorities of an assessment to study,
-- and the home page and the assessment's pace count only those, still without loading the decks. anki_deck_tree()
-- gives besides what it gave:
--   * priority_card_count: the cards of the deck's subtree of priority 1, 2 and 3 (a card without one is of 1);
--   * exclusive_notes_by_mask and closed_notes_by_mask: the exclusive and the closed notes (see 20261116000000) by the
--     priorities their cards have, as a mask (bit 1 for p1, 2 for p2, 4 for p3): element N is the notes with mask N.
--     A note gives a new card of the chosen priorities when its mask has one of them.
-- Its columns change, so it is dropped and made again with the same privileges; the Worker that is published reads
-- its columns by name and does not know the new ones (they are optional in the catalog).

drop function public.anki_deck_tree();

create function public.anki_deck_tree()
returns table (
  id text,
  name text,
  parent text,
  preset text,
  semester smallint,
  course_id text,
  assessment_id text,
  note_count integer,
  card_count integer,
  own_note_count integer,
  exclusive_note_count integer,
  closed_note_count integer,
  priority_card_count integer[],
  exclusive_notes_by_mask integer[],
  closed_notes_by_mask integer[]
)
language sql
stable
set search_path = ''
as $$
  with recursive tree (root, id) as (
    select d.id, d.id from public.anki_decks d
    union all
    select t.root, c.id from tree t join public.anki_decks c on c.parent = t.id
  ),
  cards as (
    select k.deck_id as id, count(*)::integer as cards,
           count(*) filter (where k.priority = 2)::integer as p2,
           count(*) filter (where k.priority = 3)::integer as p3
      from public.anki_cards k
     group by k.deck_id
  ),
  notes as (
    select k.note_guid, min(k.deck_id) as lo, max(k.deck_id) as hi,
           bit_or(1 << (coalesce(k.priority, 1) - 1))::integer as mask
      from public.anki_cards k
     group by k.note_guid
  ),
  exclusive as (
    select n.lo as id, count(*)::integer as notes
      from notes n
     where n.lo = n.hi
     group by n.lo
  ),
  split as (
    select distinct k.note_guid, k.deck_id, n.mask
      from public.anki_cards k
      join notes n on n.note_guid = k.note_guid and n.lo <> n.hi
  ),
  subtree as (
    select t.root as id, coalesce(sum(c.cards), 0)::integer as cards, coalesce(sum(e.notes), 0)::integer as notes,
           coalesce(sum(c.p2), 0)::integer as p2, coalesce(sum(c.p3), 0)::integer as p3
      from tree t
      left join cards c on c.id = t.id
      left join exclusive e on e.id = t.id
     group by t.root
  ),
  subtree_split as (
    select t.root as id, count(distinct s.note_guid)::integer as notes
      from tree t
      join split s on s.deck_id = t.id
     group by t.root
  ),
  split_own as (
    select s.deck_id as id, count(*)::integer as notes
      from split s
     group by s.deck_id
  ),
  -- A split note is closed for a deck of it when every deck of the note is below that one.
  closed_split as (
    select o.deck_id, o.note_guid, o.mask
      from split o
      join split x on x.note_guid = o.note_guid
      left join tree t on t.root = o.deck_id and t.id = x.deck_id
     group by o.deck_id, o.note_guid, o.mask
    having count(*) = count(t.id)
  ),
  split_closed as (
    select z.deck_id as id, count(*)::integer as notes
      from closed_split z
     group by z.deck_id
  ),
  -- The exclusive notes of each deck by mask, and the split ones closed in it (the closed notes are both).
  masks as (
    select n.lo as id, false as split, n.mask, count(*)::integer as notes
      from notes n
     where n.lo = n.hi
     group by n.lo, n.mask
    union all
    select z.deck_id, true, z.mask, count(*)::integer
      from closed_split z
     group by z.deck_id, z.mask
  ),
  -- Joined to each deck once, not looked up deck by deck: that grew with the square of the decks.
  mask_arrays as (
    select k.id,
           array_agg(coalesce(b.exclusive, 0) order by m.m) as exclusive,
           array_agg(coalesce(b.closed, 0) order by m.m) as closed
      from (select distinct x.id from masks x) k
     cross join generate_series(1, 7) m (m)
      left join (
        select x.id, x.mask, coalesce(sum(x.notes) filter (where not x.split), 0)::integer as exclusive,
               sum(x.notes)::integer as closed
          from masks x
         group by x.id, x.mask
      ) b on b.id = k.id and b.mask = m.m
     group by k.id
  )
  select d.id, d.name, d.parent, d.preset, d.semester, d.course_id, d.assessment_id,
         s.notes + coalesce(ss.notes, 0),
         s.cards,
         coalesce(e.notes, 0) + coalesce(o.notes, 0),
         coalesce(e.notes, 0),
         coalesce(e.notes, 0) + coalesce(c.notes, 0),
         array[s.cards - s.p2 - s.p3, s.p2, s.p3],
         coalesce(ma.exclusive, array_fill(0, array[7])),
         coalesce(ma.closed, array_fill(0, array[7]))
    from public.anki_decks d
    join subtree s on s.id = d.id
    left join subtree_split ss on ss.id = d.id
    left join exclusive e on e.id = d.id
    left join split_own o on o.id = d.id
    left join split_closed c on c.id = d.id
    left join mask_arrays ma on ma.id = d.id
   order by d.name collate "C";
$$;

revoke all on function public.anki_deck_tree() from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on function public.anki_deck_tree() from anon, authenticated;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    grant execute on function public.anki_deck_tree() to service_role;
  end if;
end $$;

select public.rebuild_draft();
