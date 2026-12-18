-- Plates with the same score come in the order of the books, and the main atlases (Netter, Prometheus, Feneis,
-- imaging and Rojas: the first five) come before the other books within each layer.
-- Rebuilding the draft copies every card and plate: it gets more than the session's statement time.

CREATE OR REPLACE FUNCTION public.plate_search_all(query text, books text[] DEFAULT NULL::text[], subject text DEFAULT NULL::text, after integer DEFAULT 0, max_results integer DEFAULT 24, literal boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  typed text := public.plate_clip(query);
  fixed text := case when coalesce(literal, false) then null else public.plate_correct(public.plate_clip(query)) end;
  variant record;
  part jsonb;
  terms text[] := '{}';
  titles text[] := '{}';
  similars text[] := '{}';
  norms text[] := '{}';
  last_layer integer := 0;
  relax boolean;
  function_words text[];
  acronyms jsonb;
  result jsonb;
begin
  -- (what is corrected and finds nothing does not win over what was typed and finds something: «sella turcica»)
  if fixed is not null and not public.plate_query_finds(fixed) and public.plate_query_finds(typed) then
    fixed := null;
  end if;
  -- Only a query of two words typed or more (abbreviations written whole, without synonyms nor acronyms) that are not
  -- function words is relaxed: an acronym or a one-word synonym («ACI», «lcm», «sigma») is one word, though it
  -- searches three. The first word counts though it is a function word if it is an acronym («a carótida»). The
  -- similar results only come when fewer than 5 plates match in a label, a legend's line or an abbreviation (`exact_n`,
  -- in the subject, before `books`; a title or a caption alone does not count).
  select y.function_words, y.acronyms into function_words, acronyms
    from public.plate_vocabulary y order by y.id limit 1;
  relax := (select count(*)
              from unnest(string_to_array(public.plate_normalize(coalesce(fixed, typed), false), ' '))
                   with ordinality as x (w, k)
             where x.w <> ''
               and (not (x.w = any (coalesce(function_words, '{}')))
                    or (coalesce(acronyms ? x.w, false)
                        and (length(x.w) > 1
                             or (x.k = 1 and x.w = any (string_to_array(public.plate_normalize(coalesce(fixed, typed)),
                                                                        ' '))))))) >= 2;
  -- (a plate goes in the first layer that finds it, worth what that layer finds: plate_variants())
  for variant in select * from public.plate_variants(coalesce(fixed, typed)) loop
    if not (variant.norm = any (norms)) then
      norms := norms || variant.norm;
    end if;
    part := public.plate_search_part(variant.norm, variant.whole, variant.forced);
    last_layer := greatest(last_layer, variant.layer);
    if part is not null then
      terms := terms || format('select x.*, %s as layer from (%s) x', variant.layer, part ->> 'terms');
      titles := titles || format('select x.id, %s as layer from (%s) x', variant.layer, part ->> 'titles');
      -- (the similar terms do not depend on how the last word goes: once per meaning)
      if relax and variant.layer = 0 and part ->> 'similar' is not null then
        similars := similars || (part ->> 'similar');
      end if;
    end if;
  end loop;
  if cardinality(terms) = 0 then
    terms := array['select t.plate_id, t.ord, t.text, t.place, t.marks, t.lang, 0::numeric as weight, 0 as layer
                      from public.plate_terms t where false'];
    titles := array['select p.id, 0 as layer from public.plates p where false'];
  end if;
  if cardinality(similars) = 0 then
    similars := array['select t.plate_id, t.ord, t.text, t.place, t.marks, t.lang, 0::numeric as weight
                         from public.plate_terms t where false'];
  end if;
  -- (cand is read once to weigh each plate and once more, joined to the page, for the terms it shows; with two
  -- meanings, a term found by both keeps its best weight)
  execute format($sql$
    with cand as materialized (%1$s),
    titled as (select distinct x.id, x.layer from (%2$s) x),
    -- (in the first of two layers only the plates where it is in a label, a legend's line or an abbreviation: not only
    -- in the title or a caption, the panel letters; `found` is the layer of the plate when a term finds it)
    per_weight as (
      select l.*, min(l.layer) filter (where l.layer = %4$s or l.labeled) over (partition by l.plate_id) as found
        from (select c.plate_id, c.layer, c.weight, count(*) as n,
                     bool_or(c.place in ('label', 'legend', 'abbr')) as labeled
                from cand c
               group by c.plate_id, c.layer, c.weight) l
    ),
    plate_layer as (
      select x.id, min(x.layer) as layer
        from (select distinct w.plate_id as id, w.found as layer from per_weight w where w.found is not null
              union all
              select ti.id, ti.layer from titled ti where ti.layer = %4$s) x
       group by x.id
    ),
    per_plate as (
      select distinct on (w.plate_id) w.plate_id, w.weight as top, w.n
        from per_weight w
       where w.layer = w.found
       order by w.plate_id, w.weight desc
    ),
    exact as (
      select pl.id, pl.layer,
             (case when ti.id is null then pp.top else greatest(coalesce(pp.top, 0), 15) + 100 end)
             + least(coalesce(pp.n, 0), 5) * 2 as score
        from plate_layer pl
        left join per_plate pp on pp.plate_id = pl.id
        left join titled ti on ti.id = pl.id and ti.layer = pl.layer
    ),
    exact_n as (
      select count(distinct w.plate_id) as n from per_weight w
        join public.plates p on p.id = w.plate_id
        join public.plate_books b on b.id = p.book_id
       where w.labeled and ($1::text is null or b.subject = $1)
    ),
    near as materialized (%3$s),
    near_plate as (
      select distinct on (l.plate_id) l.plate_id, l.weight as top, l.n
        from (select c.plate_id, c.weight, count(*) as n from near c group by c.plate_id, c.weight) l
       where (select n from exact_n) < 5
         and not exists (select from exact e where e.id = l.plate_id)
       order by l.plate_id, l.weight desc
    ),
    scored as (
      select e.id, e.score, false as is_similar, e.layer from exact e
      union all
      select np.plate_id, np.top + least(np.n, 5) * 2, true, 0 from near_plate np
    ),
    counted as (
      select s.*, p.book_id, b.position from scored s
        join public.plates p on p.id = s.id
        join public.plate_books b on b.id = p.book_id
       where $1::text is null or b.subject = $1
    ),
    shown as (select c.* from counted c where $2::text[] is null or c.book_id = any ($2)),
    total as (select count(*) as n, count(*) filter (where is_similar) as similar_n from shown),
    page as (
      select s.id, s.score, s.is_similar, s.layer, s.position from shown s
       order by s.is_similar, s.layer, s.position >= 5, s.score desc, s.position, s.id collate "C" offset $3 limit $4
    ),
    page_terms as (
      select c.plate_id, c.ord, c.text, c.place, c.marks, c.lang, c.weight
        from cand c join page pg on pg.id = c.plate_id and not pg.is_similar and c.layer = pg.layer
      union all
      select c.plate_id, c.ord, c.text, c.place, c.marks, c.lang, c.weight
        from near c
        join page pg on pg.id = c.plate_id and pg.is_similar
        join near_plate np on np.plate_id = c.plate_id and c.weight = np.top
    ),
    -- (what matches best first and, at the same weight, in the order of the plate: «A. angular» before a piece of
    -- running text that only contains it)
    hits as (
      select c.plate_id,
             jsonb_agg(jsonb_strip_nulls(jsonb_build_object('text', c.text, 'place', c.place,
                                                            'marks', to_jsonb(c.marks), 'lang', c.lang))
                       order by c.weight desc, c.ord) as hits
        from page_terms c
       where c.place <> 'caption'
       group by c.plate_id
    ),
    lit as (
      select c.plate_id, array_agg(distinct m) as marks
        from page_terms c cross join lateral unnest(c.marks) as m
       where c.place <> 'caption'
       group by c.plate_id
    )
    select jsonb_build_object(
      'query', btrim($5),
      'corrected', $6,
      'total', (select n from total),
      'similar', (select similar_n from total),
      'books', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'count', coalesce(k.n, 0),
                                                             'similar', coalesce(k.s, 0))
                                          order by b.position, b.id collate "C"), '[]'::jsonb)
                  from public.plate_books b
                  left join (select c.book_id, count(*) filter (where not c.is_similar) as n,
                                    count(*) filter (where c.is_similar) as s
                               from counted c group by c.book_id) k on k.book_id = b.id
                 where $1::text is null or b.subject = $1),
      'plates', (select coalesce(jsonb_agg(jsonb_build_object(
                   'id', p.id, 'bookId', p.book_id, 'plateCode', p.plate_code, 'printedPage', p.printed_page,
                   'title', p.title, 'score', round(pg.score, 2), 'similar', pg.is_similar,
                   'width', p.width, 'height', p.height,
                   'thumb', jsonb_build_object('media', p.thumb_key),
                   'marks', (select coalesce(jsonb_agg(m order by (m ->> 'id')::integer), '[]'::jsonb)
                               from jsonb_array_elements(p.marks) as m
                              where (m ->> 'id')::integer = any (l.marks)),
                   'hits', coalesce(h.hits, '[]'::jsonb))
                 order by pg.is_similar, pg.layer, pg.position >= 5, pg.score desc, pg.position, pg.id collate "C"), '[]'::jsonb)
                   from page pg
                   join public.plates p on p.id = pg.id
                   left join hits h on h.plate_id = pg.id
                   left join lit l on l.plate_id = pg.id),
      'next', case when $3 + $4 < (select n from total) then $3 + $4 end)
  $sql$,
    case when cardinality(terms) = 1 then terms[1]
         else 'select distinct on (x.plate_id, x.layer, x.ord) x.* from (' || array_to_string(terms, ' union all ')
              || ') x order by x.plate_id, x.layer, x.ord, x.weight desc' end,
    array_to_string(titles, ' union all '),
    case when cardinality(similars) = 1 then similars[1]
         else 'select distinct on (x.plate_id, x.ord) x.* from (' || array_to_string(similars, ' union all ')
              || ') x order by x.plate_id, x.ord, x.weight desc' end,
    last_layer)
  into result
  using subject, nullif(array(select b.id from public.plate_books b where b.id = any (books) order by b.id), '{}'),
        greatest(coalesce(after, 0), 0), least(greatest(coalesce(max_results, 24), 1), 60), typed, fixed;
  return result || jsonb_build_object('synonyms', public.plate_synonyms(coalesce(fixed, typed), norms));
end;
$function$;

set local statement_timeout = '15min';
select public.rebuild_draft();
