-- Adds anonymous B12 interaction signals (button clicks, study/quiz funnels, and friction points) to `panel.usage_opens()`.
-- Keeps `hourly` limited to note/deck/quiz/search so daily/hourly open charts stay unchanged.
create or replace function panel.usage_opens() returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object(
    'hourly', (select coalesce(jsonb_agg(jsonb_build_object('hour', to_char(h.hour at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                                                            'kind', h.kind, 'count', h.n) order by h.hour, h.kind), '[]')
                 from (select date_trunc('hour', e.at, 'UTC') as hour, e.kind, count(*) as n from panel.usage_events e
                        where e.at > now() - interval '31 days' and e.kind in ('note', 'deck', 'quiz', 'search')
                        group by 1, 2) h),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('kind', i.kind, 'path', i.path, 'count', i.n) order by i.n desc, i.path), '[]')
                from (select e.kind, e.path, count(*) as n from panel.usage_events e
                       where e.at > now() - interval '30 days' and e.kind in ('note', 'deck', 'quiz')
                       group by 1, 2 order by n desc, e.path limit 200) i),
    'searches', (select coalesce(jsonb_agg(jsonb_build_object('context', s.context, 'count', s.n) order by s.n desc, s.context), '[]')
                   from (select e.context, count(*) as n from panel.usage_events e
                          where e.at > now() - interval '30 days' and e.kind = 'search' group by 1) s),
    'signals', jsonb_build_object(
      'clicks', (select coalesce(jsonb_agg(jsonb_build_object('action', c.path, 'count', c.n) order by c.n desc, c.path), '[]')
                   from (select e.path, count(*) as n from panel.usage_events e
                          where e.at > now() - interval '30 days' and e.kind = 'click' group by 1) c),
      'funnels', (select coalesce(jsonb_agg(jsonb_build_object('step', f.path, 'count', f.n) order by f.path), '[]')
                    from (select e.path, count(*) as n from panel.usage_events e
                           where e.at > now() - interval '30 days' and e.kind = 'funnel' group by 1) f),
      'friction', (select coalesce(jsonb_agg(jsonb_build_object('issue', r.path, 'page', r.context, 'count', r.n) order by r.n desc, r.path, r.context), '[]')
                     from (select e.path, e.context, count(*) as n from panel.usage_events e
                            where e.at > now() - interval '30 days' and e.kind = 'friction'
                            group by 1, 2 order by n desc, e.path, e.context limit 50) r)));
$$;
