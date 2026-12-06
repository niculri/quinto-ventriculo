-- «Atlas anatomía»: every plate of the atlases, with what is written on it (labels, numbers and abbreviations, each
-- with its box) and the terms a student finds it by, and the search over those terms.
--
-- Material, like the rest of this database: the importer writes it in the draft (`--target draft`) and publishing takes
-- it to public with everything else, generically (six more tables of draft_mirror()). Only the Worker reads, as
-- service_role, through the functions below; RLS on and no policies, nothing for anon or authenticated.
--
--   * plate_books: the atlases (netter, prometheus…), with their subject (anatomia, histoembrio).
--   * plates: one row per plate, its two images in R2 (`plates/<hash>.webp`) and its marks (jsonb, as the API gives
--     them: [{ id, kind, text, box: [x, y, w, h] in 0–1, drawn? }]).
--   * plate_terms: what a plate is found by (a label, a legend's line, an abbreviation, a caption, its title), with
--     the marks it lights up. `norm` and `words` are derived here, never by the importer: plate_normalize() is the
--     only normalization, for the terms and for what a student types. A term whose `words` is null is not found yet,
--     and the draft cannot be published while one is (release_plate_changes(), publish_release()). `norm` is null
--     only after the vocabulary changed, until normalize_plate_terms().
--   * plate_vocabulary: abbreviations, synonyms (older names → current ones), optional words («músculo» may be
--     missing from a label), exclusive groups («músculo» is never «hueso»), qualifiers that are ignored
--     («(cortado)») and the students' acronyms (only in queries: «ACI», «art» for arteria and articulación).
--   * plate_words: every word of the terms with its singular, which depends on what words exist («dientes» → «diente»
--     because «diente» is a word of some term).
--   * plate_spellings: the dictionary a misspelled query is corrected with: the trustworthy words of the terms that are
--     not in Latin (written and normalized) and the vocabulary's, with how it sounds, its pairs of letters, how many
--     terms use it and its accented form (plate_correct()). A word of five letters or more used once or twice that is
--     one letter (or a sound) away from one used a hundred times more is a misprint of a book and stays out, unless
--     the vocabulary has it (`known`: «tenon», «urinario»). A word's singular or plural only makes it a known word
--     when that form is used three times or more or is `known` (a misprint used once or twice, «condutos», does not
--     make «conduto» known, nor a word only the vocabulary has, «plexus», «plexu»).
--
-- After writing, the importer makes the terms searchable a book and a few thousand terms at a time:
-- normalize_plate_terms() (only after the vocabulary changed), refresh_plate_words() (the words and the dictionary of
-- the corrections; the only call over the whole base, since a word's singular and how many terms use it depend on
-- every book; it marks the terms whose singular changed) and index_plate_terms() (`words` and the titles).
--
-- Additive: tables and functions only. The last publication stays undoable, as in 20261117000000_card_browser_index.sql.

do $$
declare
  r public.releases%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended('public.publish_release', 0));
  execute 'lock table '
          || (select string_agg(format('public.%I', x.tbl), ', ' order by x.ord) from public.release_tables() x)
          || ', public.unpublished_note_versions in share row exclusive mode';
  select * into r from public.releases x order by x.id desc limit 1;
  if r.id is not null and r.status = 'published' and r.public_digests is not null and r.before_digests is not null
     and public.release_shape() is not distinct from r.shape
     and public.release_digests('public') is not distinct from r.public_digests then
    perform set_config('qv.undoable_release', r.id::text, true);
  end if;
end $$;

create table public.plate_books (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (length(btrim(title)) between 1 and 200),
  short_title text not null check (length(btrim(short_title)) between 1 and 60),
  edition text check (edition is null or length(edition) <= 60),
  language text not null check (language ~ '^[a-z]{2}$'),
  subject text not null check (subject ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  position integer not null check (position >= 0),
  hash text not null
);

create table public.plates (
  id text primary key check (id ~ '^[a-z0-9]+:[a-z0-9]+(-[a-z0-9]+)*$' and length(id) <= 80),
  book_id text not null references public.plate_books (id),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  plate_code text check (plate_code is null or length(plate_code) <= 20),
  printed_page integer check (printed_page is null or printed_page >= 0),
  pdf_page integer not null check (pdf_page >= 1),
  title text check (title is null or length(title) <= 300),
  section text check (section is null or length(section) <= 300),
  image_key text not null check (image_key ~ '^plates/[0-9a-f]{32}\.webp$'),
  thumb_key text not null check (thumb_key ~ '^plates/[0-9a-f]{32}\.webp$'),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  marks jsonb not null check (jsonb_typeof(marks) = 'array'),
  -- The singulars of its normalized title (null until index_plate_terms()).
  title_words text[],
  -- The beginnings of those singulars (plate_word_heads()), set with them.
  title_heads text[],
  -- Every singular of its title and terms, set with them: what a similar result finds in the plate besides the term
  -- (search_plates()).
  context_words text[],
  hash text not null,
  unique (book_id, slug)
);
create index plates_title_words on public.plates using gin (title_words);
create index plates_title_heads on public.plates using gin (title_heads);
create index plates_context_words on public.plates using gin (context_words);

create table public.plate_terms (
  plate_id text not null references public.plates (id) on delete cascade,
  ord integer not null check (ord >= 0),
  text text not null check (length(btrim(text)) between 1 and 400),
  place text not null check (place in ('label', 'legend', 'abbr', 'caption', 'title')),
  marks integer[] not null,
  -- One of its marks is written on the plate (a label, a number or an abbreviation), not only in a legend.
  in_image boolean not null,
  number text check (number is null or length(number) <= 20),
  abbr text check (abbr is null or length(abbr) <= 40),
  lang text check (lang is null or lang ~ '^[a-z]{2}$'),
  display text check (display is null or length(display) <= 400),
  shared boolean not null default false,
  -- Its words as written, lowercase with their accents (plate_spelled()): the dictionary of the corrections.
  spelled text[] not null,
  -- Null after the vocabulary changed, until normalize_plate_terms().
  norm text,
  -- The singulars of `norm`, in order (null until index_plate_terms()).
  words text[],
  -- The beginnings of those singulars (plate_word_heads()), set with them: what a word half typed is looked up by.
  heads text[],
  primary key (plate_id, ord)
);
create index plate_terms_words on public.plate_terms using gin (words);
create index plate_terms_heads on public.plate_terms using gin (heads);
-- The terms still to index: empty but after an import.
create index plate_terms_pending on public.plate_terms (plate_id, ord) where words is null;
create index plate_terms_norm on public.plate_terms (norm);

create table public.plate_vocabulary (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  -- { abbreviation: what it stands for }
  abbreviations jsonb not null check (jsonb_typeof(abbreviations) = 'object'),
  -- The synonyms in order: `former[i]` becomes `current[i]`, in the terms and in what is searched.
  synonym_current text[] not null,
  synonym_former text[] not null check (cardinality(synonym_former) = cardinality(synonym_current)),
  optional text[] not null,
  -- [[«musculo», «musculos»], [«hueso», «huesos»]]: a search with a word of one group never finds a term that has a
  -- word of another and none of its own.
  exclusive jsonb not null check (jsonb_typeof(exclusive) = 'array'),
  qualifiers text[] not null,
  -- { acronym: [what it stands for, …] }, only in queries; with two meanings, both are searched.
  acronyms jsonb not null check (jsonb_typeof(acronyms) = 'object'),
  -- Words written well that the correction never takes for a misprint, though they look like one.
  known text[] not null,
  -- Only for the similar results of a query that matches no term (search_plates()): words that do not count («de»,
  -- «la»), words that have to be in the term («arteria», «derecho», «superior») and, for a word of a query, the words
  -- that meet it in the rest of the plate ({ «dedo»: [«falange», «digital», …] }).
  function_words text[] not null default '{}',
  distinctive text[] not null default '{}',
  related jsonb not null default '{}' check (jsonb_typeof(related) = 'object'),
  hash text not null
);

create table public.plate_words (
  word text primary key,
  root text not null
);
-- (whether some term has a singular: plate_query_finds() looks a word up by it before searching)
create index plate_words_root on public.plate_words (root);

create table public.plate_spellings (
  word text primary key,
  -- plate_sound(word) and plate_grams(word): what a misspelled word is looked up by.
  sound text not null,
  grams text[] not null,
  -- How many terms use it (0: only the vocabulary does), to choose between equally close words.
  uses integer not null check (uses >= 0),
  -- A word of the vocabulary's `known`: written well however few terms use it (plate_word_state()).
  known boolean not null default false,
  -- Its most common accented form on the labels, when it has accents («frénico»).
  display text
);
create index plate_spellings_sound on public.plate_spellings (sound);
create index plate_spellings_grams on public.plate_spellings using gin (grams);

alter table public.plate_books enable row level security;
alter table public.plates enable row level security;
alter table public.plate_terms enable row level security;
alter table public.plate_vocabulary enable row level security;
alter table public.plate_words enable row level security;
alter table public.plate_spellings enable row level security;

-- Normalization ------------------------------------------------------------------------------------------------------

-- Before the punctuation goes: an ordinal is its number alone, however it is written («1.ª», «1a», «1°», «1era»,
-- «3.er», «4to» → «1», «3», «4»; not after a letter or another digit, «c1a», «c12a», nor before a letter or a number,
-- «1ab»), one that still has a period after a letter is joined («c7.a» → «c7a»), and a letter with a period whose
-- abbreviation key is that letter and «_» is written so, and a space («a.carotida» → «a_ carotida»): «A.» is
-- «arteria», but «A» alone (a panel letter, the preposition «a») is not. A one-letter abbreviation with its period is
-- written whole («N.» → «nervio»: also at the end of a query, where the letter without a period stays a letter), and
-- another letter alone with a period («p. ej.», «G. linfático») is written with «_» («p_», «g_»): it is not the letter
-- alone a query ends with.
create function public.plate_dots(s text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  k text;
  val text;
begin
  if s ~ '[0-9]' then
    s := regexp_replace(s, '(?<![a-z0-9])([0-9]+)\.?(?:(?:er|[rdtvmn])?[ao]s?|er|°)(?![a-z0-9])', '\1', 'g');
  end if;
  if strpos(s, '.') = 0 then
    return s;
  end if;
  s := regexp_replace(s, '([0-9])\.([ao]s?)\M', '\1\2', 'g');
  for k in select x.k
             from public.plate_vocabulary v, jsonb_object_keys(v.abbreviations) as x (k)
            where v.id = (select y.id from public.plate_vocabulary y order by y.id limit 1)
              and x.k ~ '^[a-z]+_$'
            order by x.k collate "C" loop
    s := regexp_replace(s, '\m' || left(k, -1) || '\.', k || ' ', 'g');
  end loop;
  for k, val in select a.k, a.x
                  from public.plate_vocabulary v, jsonb_each_text(v.abbreviations) as a (k, x)
                 where v.id = (select y.id from public.plate_vocabulary y order by y.id limit 1)
                   and a.k ~ '^[a-z]$'
                 order by a.k collate "C" loop
    s := regexp_replace(s, '\m' || k || '\.', val || ' ', 'g');
  end loop;
  return regexp_replace(s, '\m([a-z])\.', '\1_ ', 'g');
end;
$$;

-- Lowercase, without accents nor punctuation, the qualifiers out (in parentheses or after a comma: «(cortado)»,
-- «, cortada y reclinada»), the abbreviations written whole, the older names by the current ones (unless `synonyms`
-- is false) and a word repeated next to itself once («tonsila (amígdala) palatina»). With `last_letter` (a query),
-- a last word of one letter after another stays a letter, though it is an abbreviation («arteria r» is not «arteria
-- ramo»).
create function public.plate_normalize(t text, synonyms boolean default true, last_letter boolean default false)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- (local arrays: an element of a record's field is copied whole on each access, six times slower)
  qualifiers text[];
  abbreviations jsonb;
  former text[];
  current text[];
  s text;
  i integer;
begin
  select x.qualifiers, x.abbreviations, x.synonym_former, x.synonym_current
    into qualifiers, abbreviations, former, current
    from public.plate_vocabulary x order by x.id limit 1;
  -- The circled numbers of Prometheus come out of its PDF as Ethiopic letters stuck to the name.
  s := regexp_replace(coalesce(t, ''), '[\u1260-\u126f]', ' ', 'g');
  s := public.plate_dots(extensions.unaccent(lower(normalize(s, NFKC))));
  if cardinality(qualifiers) > 0 then
    s := regexp_replace(s, '\([^()]*\m(' || array_to_string(qualifiers, '|') || ')\M[^()]*\)', ' ', 'g');
    s := regexp_replace(s, ',[^,()]*\m(' || array_to_string(qualifiers, '|') || ')\M[^,()]*', ' ', 'g');
  end if;
  s := regexp_replace(s, '[^[:alnum:]_[:space:]\u03b1-\u03c9\u00b5]', ' ', 'g');
  s := coalesce((select string_agg(case when last_letter and x.n = x.k and x.k > 1 and length(x.w) = 1 then x.w
                                        else coalesce(abbreviations ->> x.w, x.w) end, ' ' order by x.n)
                   from (select y.w, y.n, count(*) over () as k
                           from regexp_split_to_table(btrim(s), '\s+') with ordinality as y (w, n)
                          where y.w <> '') x), '');
  s := ' ' || extensions.unaccent(s) || ' ';
  for i in 1 .. case when synonyms then coalesce(cardinality(former), 0) else 0 end loop
    s := replace(s, ' ' || former[i] || ' ', ' ' || current[i] || ' ');
  end loop;
  return regexp_replace(btrim(s), '\y(\w+)( \1\y)+', '\1', 'g');
end;
$$;

-- A word's singular: the form without the plural ending that is a word of some term, else by the rule of «-es» after
-- a consonant and «-s» otherwise. Words of three letters or fewer stay.
create function public.plate_root(w text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
           when length(w) <= 3 or right(w, 1) <> 's' then w
           else coalesce(
             (select c.form
                from (values (1, case when right(w, 3) = 'ces' then left(w, -3) || 'z' end),
                             (2, case when right(w, 2) = 'es' then left(w, -2) end),
                             (3, left(w, -1))) as c (i, form)
               where c.form is not null and exists (select from public.plate_words x where x.word = c.form)
               order by c.i
               limit 1),
             case when length(w) > 4 and right(w, 2) = 'es' and substr(w, length(w) - 2, 1) not in ('a', 'e', 'i', 'o', 'u')
                  then left(w, -2) else left(w, -1) end)
         end;
$$;

create function public.plate_roots(norm text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(public.plate_root(w) order by n), '{}')
    from unnest(string_to_array(norm, ' ')) with ordinality as x (w, n)
   where w <> '';
$$;

-- The beginnings (one to three letters) of each word: the last word of a query, half typed, is looked up by its first
-- three letters in a GIN index, instead of by every word that starts that way.
create function public.plate_word_heads(words text[])
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(distinct h), '{}')
    from unnest(words) as w, unnest(array[left(w, 1), left(w, 2), left(w, 3)]) as h
   where w <> '';
$$;

-- Spelling: what a word that is not in the atlases is corrected to ----------------------------------------------------

-- The words of a text as written, lowercase and with their accents: what a correction shows («frénico»).
create function public.plate_spelled(t text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(w order by i), '{}')
    from unnest(regexp_split_to_array(lower(normalize(regexp_replace(coalesce(t, ''), '[በ-ቯ]', ' ', 'g'),
                                                     NFKC)),
                                      '[^0-9a-zàáâäçèéêëìíîïñòóôöùúûüý]+')) with ordinality as x (w, i)
   where w <> '';
$$;

-- The words of what a student typed, before abbreviations and synonyms: lowercase, without accents nor punctuation.
create function public.plate_tokens(t text)
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(w order by i), '{}')
    from unnest(regexp_split_to_array(btrim(regexp_replace(
           public.plate_dots(extensions.unaccent(lower(normalize(regexp_replace(coalesce(t, ''), '[በ-ቯ]', ' ', 'g'),
                                                                 NFKC)))),
           '[^[:alnum:]_[:space:]α-ωµ]', ' ', 'g')), '\s+')) with ordinality as x (w, i)
   where w <> '';
$$;

-- How a word sounds in Spanish: b/v, s/c/z, a silent h, ll/y, g/j before e/i, qu/k/c, rr/r and double letters.
create function public.plate_sound(w text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
           replace(replace(replace(replace(
             regexp_replace(replace(
               regexp_replace(regexp_replace(replace(replace(w, 'ch', '#'), 'h', ''), 'g([ei])', 'j\1', 'g'),
                              'gu([ei])', 'g\1', 'g'),
               'qu', 'k'), 'c([ei])', 's\1', 'g'),
             'c', 'k'), 'z', 's'), 'v', 'b'), 'll', 'y'),
           '(.)\1+', '\1', 'g');
$$;

-- The pairs of letters of a word, with its beginning (^) and end ($): a word one letter away keeps all but three of
-- them, which narrows the words worth measuring (plate_edit_distance()).
create function public.plate_grams(w text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(distinct substr('^' || w || '$', i, 2)), '{}')
    from generate_series(1, length(w) + 1) as i;
$$;

-- Letters to insert, delete, change or swap (two next to each other) to go from one word to the other.
create function public.plate_edit_distance(a text, b text)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  x text[] := string_to_array(a, null);
  y text[] := string_to_array(b, null);
  la integer := coalesce(cardinality(x), 0);
  lb integer := coalesce(cardinality(y), 0);
  prev2 integer[];
  prev integer[];
  cur integer[];
  i integer;
  j integer;
begin
  if la = 0 or lb = 0 then
    return greatest(la, lb);
  end if;
  prev := array(select generate_series(0, lb));
  for i in 1 .. la loop
    cur := array[i];
    for j in 1 .. lb loop
      cur := cur || least(prev[j + 1] + 1, cur[j] + 1, prev[j] + case when x[i] = y[j] then 0 else 1 end);
      if i > 1 and j > 1 and x[i] = y[j - 1] and x[i - 1] = y[j] then
        cur[j + 1] := least(cur[j + 1], prev2[j - 1] + 1);
      end if;
    end loop;
    prev2 := prev;
    prev := cur;
  end loop;
  return prev[lb + 1];
end;
$$;

-- The word and each form of it with one letter less: two words one letter apart share one of them (a misprint of the
-- dictionary is found by these, refresh_plate_words()).
create function public.plate_deletions(w text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[w] || coalesce(array_agg(left(w, i - 1) || substr(w, i + 1)), '{}')
    from generate_series(1, length(w)) as i;
$$;

-- The words `w`, not in the atlases, may be corrected to, as the labels write them: the ones that sound the same (the
-- fewest letters away), else the ones one letter away (two from eight letters on). The ones the most terms use first,
-- at most six; empty when there is none.
create function public.plate_candidates(w text)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  k integer := case when length(w) >= 8 then 2 else 1 end;
  found text[];
begin
  select array_agg(coalesce(c.display, c.word) order by c.uses desc, c.word collate "C") into found
    from (select x.*, rank() over (order by x.d) as r
            from (select s.word, s.display, s.uses, public.plate_edit_distance(w, s.word) as d
                    from public.plate_spellings s
                   where s.sound = public.plate_sound(w) and s.word !~ '[0-9]') x) c
   where c.r = 1;
  if found is null then
    -- (one-shot plan: with the word known, the pairs of letters go to the GIN index and only the few words that keep
    -- enough of them are measured)
    execute $sql$
      with near as materialized (
        select s.word, s.display, s.uses
          from public.plate_spellings s
         where s.grams && $1 and abs(length(s.word) - length($2)) <= $3 and s.word !~ '[0-9]'
           and (select count(*) from unnest(s.grams) as x where x = any ($1))
               >= greatest(1, cardinality($1) - 3 * $3, cardinality(s.grams) - 3 * $3)),
      measured as (select n.*, public.plate_edit_distance($2, n.word) as d from near n)
      select array_agg(coalesce(c.display, c.word) order by c.uses desc, c.word collate "C")
        from (select m.*, rank() over (order by m.d) as r from measured m where m.d <= $3) c
       where c.r = 1
    $sql$ into found using public.plate_grams(w), w, k;
  end if;
  return coalesce(found[1:6], '{}');
end;
$$;

-- What the correction does with a word of a query: 'known' (never corrected: one or two letters, a digit, an
-- abbreviation or acronym, a word of the dictionary, or its singular or plural when that form is used three times or
-- more or is `known`; and the last word when it is the beginning of an ordinal written in letters, of three letters
-- or more, which searches its number too: «septim» is not «septum»), 'begins' (the last word, half typed: not a word,
-- but the beginning of one) or 'unknown'.
create function public.plate_word_state(w text, is_last boolean)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.plate_vocabulary;
begin
  select * into v from public.plate_vocabulary x order by x.id limit 1;
  if length(w) <= 2 or w ~ '[0-9]' or coalesce(v.abbreviations ? w, false) or coalesce(v.acronyms ? w, false)
     or exists (select from public.plate_spellings s where s.word = w)
     or exists (select from public.plate_spellings s
                 where s.word in (public.plate_root(w), w || 's', w || 'es',
                                  case when right(w, 1) = 'z' then left(w, -1) || 'ces' end)
                   and s.word <> w and (s.uses >= 3 or s.known)) then
    return 'known';
  end if;
  if is_last and length(w) >= 3
     and exists (select from jsonb_each_text(v.abbreviations) as a (k, x)
                  where a.k ~ '^[a-z]+$' and a.x ~ '^[0-9]+$' and starts_with(a.k, w)) then
    return 'known';
  end if;
  if is_last and exists (select from public.plate_spellings s where starts_with(s.word, w)) then
    return 'begins';
  end if;
  return 'unknown';
end;
$$;

-- `pieces` (a query split at its spaces) with the words of `chosen` in place of theirs: word n is token `tok[n]` of
-- piece `piece[n]`, and a piece with a word changed is written again from its tokens.
create function public.plate_rebuild(pieces text[], piece integer[], words text[], chosen text[])
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(string_agg(
           case when exists (select from unnest(piece, chosen) as y (i, c) where y.i = x.i and y.c is not null)
                then (select string_agg(coalesce(z.c, z.w), ' ' order by z.n)
                        from unnest(piece, words, chosen) with ordinality as z (i, w, c, n)
                       where z.i = x.i)
                else x.p end, ' ' order by x.i), '')
    from unnest(pieces) with ordinality as x (p, i);
$$;

-- Whether `query` finds any plate, as it is (without correcting it). A variant with a word that has to be there
-- (not optional, not the last one, half typed) and that no term nor title has finds nothing, without searching. With
-- two layers, only the one below: it finds all the one above does.
create function public.plate_query_finds(query text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v record;
  part jsonb;
  found boolean;
begin
  for v in select x.norm, x.whole, x.forced
             from (select y.*, max(y.layer) over () as bottom from public.plate_variants(query) y) x
            where x.layer = x.bottom loop
    continue when length(v.norm) > 2 and exists (
      select from unnest(public.plate_roots(v.norm)) with ordinality as x (w, i)
       where x.i < cardinality(string_to_array(v.norm, ' '))
         and not (x.w = any (coalesce((select y.optional from public.plate_vocabulary y order by y.id limit 1), '{}')))
         and not exists (select from public.plate_words z where z.root = x.w)
         and not exists (select from public.plates p where p.title_words @> array[x.w]));
    part := public.plate_search_part(v.norm, v.whole, v.forced);
    if part is not null then
      execute format('select exists (%s) or exists (%s)', part ->> 'terms', part ->> 'titles') into found;
      if found then
        return true;
      end if;
    end if;
  end loop;
  return false;
end;
$$;

-- `query` with each word that is not in the atlases corrected (written as the labels write it), the rest as it was
-- typed; null when nothing was. Between candidates equally close, the first that finds plates with the rest of the
-- query (else the most used). The last word half typed is only corrected when the query finds nothing and a candidate
-- does. At most twelve whole queries are tried (plate_query_finds()), and at most 40 words in all (a query of twelve
-- words, three times): a long query costs more to try; then the most used goes. Only the first six different unknown
-- words look for candidates, once each; the others stay as typed. What is corrected is searched as if it had been
-- typed so.
create function public.plate_correct(query text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pieces text[] := regexp_split_to_array(btrim(left(coalesce(query, ''), 200)), '\s+');
  piece integer[] := '{}';
  words text[] := '{}';
  chosen text[] := '{}';
  options jsonb[] := '{}';
  toks text[];
  cands text[];
  half_typed integer;
  last_piece integer;
  n integer := 0;
  tries integer := 0;
  most integer;
  seen jsonb := '{}';
  looked integer := 0;
  c text;
  i integer;
  j integer;
begin
  for i in 1 .. cardinality(pieces) loop
    if cardinality(public.plate_tokens(pieces[i])) > 0 then
      last_piece := i;
    end if;
  end loop;
  for i in 1 .. coalesce(last_piece, 0) loop
    toks := public.plate_tokens(pieces[i]);
    for j in 1 .. cardinality(toks) loop
      n := n + 1;
      piece := piece || i;
      words := words || toks[j];
      chosen := chosen || null::text;
      options := options || null::jsonb;
      case public.plate_word_state(toks[j], i = last_piece and j = cardinality(toks))
        when 'unknown' then
          if not seen ? toks[j] then
            cands := case when looked < 6 then public.plate_candidates(toks[j]) else '{}' end;
            seen := seen || jsonb_build_object(toks[j], to_jsonb(cands));
            looked := looked + 1;
          else
            cands := array(select e from jsonb_array_elements_text(seen -> toks[j]) with ordinality as x (e, o)
                            order by o);
          end if;
          if cardinality(cands) > 0 then
            chosen[n] := cands[1];
            options[n] := to_jsonb(cands);
          end if;
        when 'begins' then
          half_typed := n;
        else
      end case;
    end loop;
  end loop;
  most := least(12, 40 / greatest(n, 1));
  for i in 1 .. n loop
    continue when options[i] is null or jsonb_array_length(options[i]) < 2;
    for c in select e from jsonb_array_elements_text(options[i]) with ordinality as x (e, o) order by o loop
      exit when tries >= most;
      tries := tries + 1;
      if public.plate_query_finds(public.plate_rebuild(pieces, piece, words, chosen[1:i - 1] || c || chosen[i + 1:]))
      then
        chosen[i] := c;
        exit;
      end if;
    end loop;
  end loop;
  if half_typed is not null and tries < most then
    tries := tries + 1;
    if not public.plate_query_finds(public.plate_rebuild(pieces, piece, words, chosen)) then
      foreach c in array public.plate_candidates(words[half_typed]) loop
        exit when tries >= most;
        tries := tries + 1;
        if public.plate_query_finds(
             public.plate_rebuild(pieces, piece, words, chosen[1:half_typed - 1] || c || chosen[half_typed + 1:]))
        then
          chosen[half_typed] := c;
          exit;
        end if;
      end loop;
    end if;
  end if;
  return case when exists (select from unnest(chosen) as x where x is not null)
              then public.plate_rebuild(pieces, piece, words, chosen) end;
end;
$$;

-- What is searched, in words: `query` up to its 200th character and its 12th word (its pieces, split at the spaces,
-- while their words do not pass 12), so that no query costs more than one of twelve words.
create function public.plate_clip(query text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  out text[] := '{}';
  p text;
  n integer := 0;
begin
  foreach p in array regexp_split_to_array(btrim(left(coalesce(query, ''), 200)), '\s+') loop
    n := n + cardinality(public.plate_tokens(p));
    exit when n > 12;
    out := out || p;
  end loop;
  return array_to_string(out, ' ');
end;
$$;

-- What is searched, normalized: `query` once, or once per meaning of each acronym in it («art»: arteria and
-- articulación), up to eight; with whether its last word goes whole (not as the beginning of one) and the optional
-- words a synonym brought (their singulars), in `layer` 0. A last word of a single letter that is not a function word
-- goes whole («músculo v» is «V», not «vasto»); then every meaning comes again in `layer` 1, with that letter as the
-- beginning of a word: search_plates() lists the plates of layer 0 first and, below them, the rest («vasto»…). A
-- function word («a», «e», «o», «u», «y») is always the beginning of one («arteria a»: axilar, aorta…). An acronym that is also a word of the labels («ACI» in a book) is
-- searched as well as it is, as a whole word («ácigos» is not «aci»); a cut typed as the last word is searched as well
-- as it is, as the beginning of every word it starts («cara artic»: articulación and articular). A one-letter acronym
-- («a», «v») counts only as the first word and when no synonym took it («V par» is the trigeminal nerve, not «vena
-- par»), and is not searched as it is. An optional word that was not typed and that a synonym brought («triquetro» →
-- «hueso piramidal») is needed, but by the term that is exactly the rest («Piramidal»). A last word of one letter after
-- another stays a letter, though it is an abbreviation («arteria r»: radial, renal…, not «ramo»). An ordinal written
-- in letters alone («tercer») goes whole, its number as a word of the term; the beginning of three letters or more of
-- one («terc», «costilla prim») searches as well, after, its number, whole. With two layers, each has the first four
-- meanings (eight in all, as without them).
create function public.plate_variants(query text)
returns table (norm text, whole boolean, forced text[], layer integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.plate_vocabulary;
  toks text[] := public.plate_tokens(query);
  free text[] := string_to_array(public.plate_normalize(query), ' ');
  out text[] := array[''];
  ends_whole boolean[] := array[false];
  options text[];
  whole_options boolean[];
  last_word text := toks[cardinality(toks)];
  acronym boolean;
  numbers text[] := '{}';
  w text;
  k integer := 0;
begin
  select * into v from public.plate_vocabulary x order by x.id limit 1;
  acronym := exists (select from unnest(toks) with ordinality as t (w, i)
                      where coalesce(v.acronyms ? t.w, false)
                        and (length(t.w) > 1 or (t.i = 1 and t.w = any (free))));
  if not acronym then
    out := array[query];
  else
    foreach w in array toks loop
      k := k + 1;
      if v.acronyms ? w and (length(w) > 1 or (k = 1 and w = any (free))) then
        options := array(select e from jsonb_array_elements_text(v.acronyms -> w) with ordinality as x (e, i) order by i);
        whole_options := array_fill(false, array[cardinality(options)]);
        if length(w) = 1 then
          null;  -- «a», «v»: the letter alone is not a name («Rama a la carótida»)
        elsif k = cardinality(toks) and exists (select from unnest(options) as o where starts_with(o, w)) then
          options := options || w;
          whole_options := whole_options || false;
        elsif exists (select from public.plate_words x
                       where x.word = any (string_to_array(public.plate_normalize(w), ' '))) then
          options := options || w;
          whole_options := whole_options || (k = cardinality(toks));
        end if;
      else
        options := array[w];
        whole_options := array[false];
      end if;
      select array_agg(y.s order by y.r), array_agg(y.e order by y.r) into out, ends_whole
        from (select btrim(a.s || ' ' || o.s) as s, o.e, row_number() over (order by a.i, o.i) as r
                from unnest(out) with ordinality as a (s, i),
                     unnest(options, whole_options) with ordinality as o (s, e, i)) y
       where y.r <= 8;
    end loop;
  end if;
  if cardinality(toks) = 1 and last_word ~ '^[a-z]+$'
     and coalesce(v.abbreviations ->> last_word, '') ~ '^[0-9]+$' then
    ends_whole := array(select true from unnest(ends_whole));
  elsif length(last_word) >= 3 and last_word ~ '^[a-z]+$'
        and coalesce(v.abbreviations ->> last_word, '') !~ '^[0-9]+$' and not coalesce(v.acronyms ? last_word, false) then
    numbers := array(select x.n
                       from (select distinct a.x as n from jsonb_each_text(v.abbreviations) as a (k, x)
                              where a.k ~ '^[a-z]+$' and a.x ~ '^[0-9]+$' and starts_with(a.k, last_word)) x
                      order by x.n::integer);
  end if;
  if cardinality(numbers) > 0 then
    select out || array_agg(regexp_replace(b.s, '\S+$', x.n) order by b.i, x.i),
           ends_whole || array_agg(true order by b.i, x.i)
      into out, ends_whole
      from unnest(case when acronym then out else array[array_to_string(toks, ' ')] end) with ordinality as b (s, i),
           unnest(numbers) with ordinality as x (n, i);
  end if;
  return query
    with meaning as (
      select x.n, x.e or x.letter as e, x.letter, x.i, row_number() over (order by x.i) as r,
             array(select distinct public.plate_root(u)
                     from unnest(string_to_array(x.n, ' ')) as u
                    where u = any (v.optional)
                      and not (u = any (string_to_array(public.plate_normalize(x.s, false, true), ' ')))) as forced
        from (select distinct on (n) n, coalesce(ends_whole[i], false) as e, s, i,
                     n ~ '(^| )[a-z]$' and not (right(n, 1) = any (coalesce(v.function_words, '{}'))) as letter
                from unnest(out) with ordinality as y (s, i), public.plate_normalize(y.s, true, true) as n
               order by n, i) x),
    kept as (select m.*, exists (select from meaning z where z.letter and z.r <= 8) as layered from meaning m)
    select y.n, y.e, y.forced, y.k
      from (select m.n, m.e, m.forced, 0 as k, m.i from kept m where m.r <= case when m.layered then 4 else 8 end
            union all
            select m.n, m.e and not m.letter, m.forced, 1, m.i from kept m where m.layered and m.r <= 4) y
     order by y.k, y.i;
end;
$$;

-- The SQL of one search of search_plates(), for one normalized query (`q_norm`): { terms: the terms it finds with
-- their weight, titles: the plates whose title names it }; null for an empty query. Its last word is the beginning of
-- a word unless `whole`; the optional words in `forced` (a synonym brought them) are needed, but by a term that is
-- exactly the rest. `similar`: the terms of a similar result (search_plates()), or null when the query is not relaxed
-- (fewer than two words typed that are not function words). Literals, never the student's text: what is interpolated
-- comes out of plate_normalize(), plate_roots() and the vocabulary, quoted with %L.
create function public.plate_search_part(q_norm text, whole boolean default false, forced text[] default '{}')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.plate_vocabulary;
  q text[] := public.plate_roots(q_norm);
  n integer;
  opt text[];
  may_miss text[];
  skip text[];
  above boolean;
  short boolean;
  other text;
  core text[];
  required text[];
  last_begins boolean;
  terms_found text;
  starts text := 'false';
  titles_found text;
  exact text;
  clash text := 'false';
  g jsonb;
  content text[];
  must text[];
  seen text[] := '{}';
  word text;
  k integer;
  plate_cols text[] := '{}';
  in_context text[] := '{}';
  title_n text[] := '{}';
  context_n text[] := '{}';
  missing_n text[] := '{}';
  term_in text;
  term_near text;
  near_sql text;
begin
  n := cardinality(q);
  if n = 0 then
    return null;
  end if;
  select * into v from public.plate_vocabulary x order by x.id limit 1;
  -- A query of optional words only («músculo hueso») needs every one of them.
  opt := case when q <@ coalesce(v.optional, '{}') then '{}' else coalesce(v.optional, '{}') end;
  may_miss := array(select w from unnest(opt) as w where not (w = any (coalesce(forced, '{}'))));
  core := coalesce(nullif(array(select w from unnest(q) with ordinality as x (w, i) where not (w = any (opt)) order by i),
                          '{}'), q);
  last_begins := not coalesce(whole, false);
  -- With a last letter whole (the layer above) «músculo» and «hueso» typed have to be in the term, also in the exact
  -- one: «musculo t» is not «Onda T», nor «musculo v» the label «V». (The similar result still lets them be missing:
  -- `may_miss`.)
  above := not last_begins and q[n] ~ '^[a-z]$';
  skip := case when above then '{}' else may_miss end;
  -- Acronyms and numbers of one or two letters are only exact; not the number of an ordinal alone («tercer»), whole.
  short := length(q_norm) <= 2 and not (not last_begins and q_norm ~ '^[0-9]+$');
  -- A last letter alone as a beginning is another word of the term than the ones before: «vena v» is not «vena».
  other := case when last_begins and n > 1 and length(q[n]) = 1
                then format(' and (u = %L or not (u = any (%L::text[])))', q[n], q[1:n - 1]) else '' end;
  -- (each word once: a word repeated in the query would read its list of the GIN index again)
  required := array(select distinct w from unnest(q[1:n - 1]) as w where not (n > 1 and w = any (skip)));
  if not last_begins and not (n > 1 and q[n] = any (skip)) and not (q[n] = any (required)) then
    required := required || q[n];
  end if;
  -- (the term is the query, or the query without its optional words; in the layer above, only the query)
  exact := case when above then format('t.words = %L::text[]', q)
                else format($f$(t.words = %1$L::text[] or (%2$L::text[] <@ t.words
                   and case when t.words && %3$L::text[]
                            then coalesce(nullif(array(select w from unnest(t.words) with ordinality as x (w, i)
                                                        where not (w = any (%3$L::text[])) order by i), '{}'), t.words)
                            else t.words end = %2$L::text[]))$f$, q, core, opt) end;
  if short then
    terms_found := format('t.norm = %L', q_norm);
    titles_found := format('p.title_words @> %L::text[]', q);
  else
    -- (cheap array tests first; plate_words_match() only on what passes them)
    titles_found := concat_ws(' and ', 'p.title <> ''''',
      case when cardinality(required) > 0 then format('p.title_words @> %L::text[]', required) end,
      case when last_begins and not (n > 1 and q[n] = any (skip))
           then format('p.title_heads @> %L::text[]', array[left(q[n], 3)]) end,
      format('public.plate_words_match(%L::text[], p.title_words, %L::text[], %L)', q, skip, not last_begins));
    starts := case when n = 1 and last_begins then format('starts_with(t.words[1], %L)', q[1])
                   when n = 1 then format('t.words[1] = %L', q[1])
                   -- (plate_words_match() on the first n words, written out: `required` has every word but the last
                   -- one when it begins a word, and the optional ones that may be missing)
                   else concat_ws(' and ', format('t.words[1:%s] @> %L::text[]', n, required),
                     case when last_begins and not (q[n] = any (skip))
                          then format('exists (select from unnest(t.words[1:%s]) as u where starts_with(u, %L)%s)',
                                      n, q[n], other)
                     end) end;
    terms_found := concat_ws(' and ', 'true',
      case when cardinality(required) > 0 then format('t.words @> %L::text[]', required) end,
      case when last_begins and not (n > 1 and q[n] = any (skip))
           then format('t.heads @> %L::text[] and exists (select from unnest(t.words) as u where starts_with(u, %L)%s)',
                       array[left(q[n], 3)], q[n], other) end);
    -- (only when an optional word typed may not be missing: otherwise every such term is already found; above, the
    -- exact term is the query, already found)
    if not above and q && array(select w from unnest(opt) as w where not (w = any (skip))) then
      terms_found := format('(%s) or (t.words @> %L::text[] and %s)', terms_found, core, exact);
    end if;
  end if;
  for g in select e from jsonb_array_elements(coalesce(v.exclusive, '[]'::jsonb)) as e loop
    if q && array(select jsonb_array_elements_text(g)) then
      clash := clash || format(' or (not t.words && %L::text[] and t.words && %L::text[])',
        array(select jsonb_array_elements_text(g)),
        array(select jsonb_array_elements_text(h) from jsonb_array_elements(v.exclusive) as h where h <> g));
    end if;
  end loop;
  -- The similar result, relaxed: the function words do not count; the first word of the rest and the distinctive ones
  -- (or with a digit, or optional and brought by a synonym) have to be in the term; each other one may be in the term,
  -- in the title or the other terms of the plate (it, or a word related to it), and with two of those or more one may
  -- be nowhere. 50, less 8 for each word found in the title (or by a related word in the term), 12 for each in another
  -- term and 25 for the one missing.
  content := array(select x.w from unnest(q) with ordinality as x (w, i)
                    where not (x.w = any (coalesce(v.function_words, '{}'))) order by x.i);
  -- (an optional word a synonym brought does not count: «triquetro» is one word, though it searches «hueso piramidal»)
  if length(q_norm) > 2
     and (select count(*) from unnest(content) as x where not (x = any (coalesce(forced, '{}')))) >= 2 then
    must := array(select distinct x.w from unnest(content) with ordinality as x (w, i)
                   where x.i = 1 or x.w = any (coalesce(v.distinctive, '{}')) or x.w ~ '[0-9]'
                      or x.w = any (coalesce(forced, '{}')));
    foreach word in array content loop
      continue when word = any (must) or word = any (may_miss) or word = any (seen);
      seen := seen || word;
      k := cardinality(seen);
      -- (each other word, by plate: whether the title or the rest of the plate has it or a related one; by term:
      -- whether the term has it, or a related one)
      g := to_jsonb(array(select distinct public.plate_root(x)
                            from unnest(array[word] || array(select jsonb_array_elements_text(
                                                               coalesce(v.related -> word, '[]'::jsonb)))) as x));
      plate_cols := plate_cols || format('p.title_words && %2$L::text[] as ti%1$s, p.context_words && %2$L::text[] as ci%1$s',
                                         k, array(select jsonb_array_elements_text(g)));
      in_context := in_context || format('pl.ci%s::integer', k);
      term_in := format('(%L = any (t.words))', word);
      term_near := format('(t.words && %L::text[] or pl.ti%s)', array(select jsonb_array_elements_text(g)), k);
      title_n := title_n || format('case when not %s and %s then 1 else 0 end', term_in, term_near);
      context_n := context_n || format('case when not %s and not %s and pl.ci%s then 1 else 0 end',
                                       term_in, term_near, k);
      missing_n := missing_n || format('case when pl.ci%s then 0 else 1 end', k);
    end loop;
    near_sql := format($f$
      select n.* from (
      with pl as materialized (
        select p.id%1$s from public.plates p where p.context_words @> %2$L::text[])
      select t.plate_id, t.ord, t.text, t.place, t.marks, t.lang,
             greatest(50 - 8 * (%3$s) - 12 * (%4$s) - 25 * (%5$s), 2)::numeric
             * case t.place when 'abbr' then 0.9 when 'caption' then 0.3 else 1 end
             * case when t.in_image or t.place = 'caption' then 1 else 0.5 end as weight
        from pl
        join public.plate_terms t on t.plate_id = pl.id
       where (%6$s) >= %7$s and t.words @> %2$L::text[] and not (%8$s)) n$f$,
      coalesce(', ' || nullif(array_to_string(plate_cols, ', '), ''), ''), must,
      coalesce(nullif(array_to_string(title_n, ' + '), ''), '0'),
      coalesce(nullif(array_to_string(context_n, ' + '), ''), '0'),
      coalesce(nullif(array_to_string(missing_n, ' + '), ''), '0'),
      coalesce(nullif(array_to_string(in_context, ' + '), ''), '0'),
      cardinality(seen) - case when cardinality(seen) >= 2 then 1 else 0 end, clash);
  end if;
  return jsonb_build_object(
    'similar', near_sql,
    'terms', format($f$
      select t.plate_id, t.ord, t.text, t.place, t.marks, t.lang,
             (case when %1$s or %2$s then 100
                   when %3$s then 80
                   else 60 end)::numeric
             * case t.place when 'abbr' then 0.9 when 'caption' then 0.3 else 1 end
             * case when t.in_image or t.place = 'caption' then 1 else 0.5 end as weight
        from public.plate_terms t
       where (%4$s) and not (%5$s)$f$,
      case when short then 'true' else 'false' end, exact, starts, terms_found, clash),
    'titles', 'select p.id from public.plates p where ' || titles_found);
end;
$$;

-- After the vocabulary changed: `norm` of at most `max_terms` terms of a book. Returns { written, left }; the importer
-- calls it again until `left` is 0.
create function public.normalize_plate_terms(book_id text, max_terms integer default 5000)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.plate_terms t set norm = public.plate_normalize(t.text)
   where (t.plate_id, t.ord) in (
     select y.plate_id, y.ord from public.plate_terms y join public.plates p on p.id = y.plate_id
      where p.book_id = normalize_plate_terms.book_id and y.norm is null
      order by y.plate_id, y.ord
      limit greatest(coalesce(max_terms, 5000), 1));
  get diagnostics n = row_count;
  return jsonb_build_object('written', n, 'left', (
    select count(*) from public.plate_terms y join public.plates p on p.id = y.plate_id
     where p.book_id = normalize_plate_terms.book_id and y.norm is null));
end;
$$;

-- Once no term lacks `norm`: every word of the terms with its singular. The terms with a word whose singular changed
-- lose their `words`, and so do the titles if any word came or went (a title's singular depends on what words exist).
-- Writes nothing when nothing changed. Returns { words: how many changed, books: the books with something to index }.
create function public.refresh_plate_words()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  vocab text[];
  changed text[];
  before_roots text[];
  n integer := 0;
  m integer := 0;
begin
  if exists (select from public.plate_terms t where t.norm is null) then
    raise exception 'refresh_plate_words: some terms are not normalized yet' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct w), '{}') into vocab
    from public.plate_terms t cross join lateral unnest(string_to_array(t.norm, ' ')) as w
   where w <> '';
  delete from public.plate_words x where x.word not in (select unnest(vocab));
  get diagnostics n = row_count;
  insert into public.plate_words (word, root)
  select v, v from unnest(vocab) as v
   where not exists (select from public.plate_words x where x.word = v);
  get diagnostics m = row_count;
  select coalesce(array_agg(x.word), '{}'), coalesce(array_agg(x.root), '{}') into changed, before_roots
    from (select y.word, y.root, public.plate_root(y.word) as after from public.plate_words y) x
   where x.root is distinct from x.after;
  update public.plate_words x set root = public.plate_root(x.word) where x.word = any (changed);
  update public.plate_terms t set words = null, heads = null
   where t.words && before_roots and string_to_array(t.norm, ' ') && changed;
  if n + m + cardinality(changed) > 0 then
    update public.plates p set title_words = null, title_heads = null where p.title_words is not null;
  end if;
  -- The dictionary of the corrections, writing only what changed: the words of the terms that are not in Latin
  -- (written and normalized) and the vocabulary's, without the misprints of the books.
  with written as (
         select t.plate_id, t.ord, s as form, extensions.unaccent(s) as word
           from public.plate_terms t cross join lateral unnest(t.spelled) as s
          where t.lang is distinct from 'la'),
       vocabulary_words as (
         select w as word, bool_or(w = any (v.known)) as known
           from public.plate_vocabulary v
           cross join lateral unnest(string_to_array(array_to_string(
             v.synonym_current || v.synonym_former || v.optional || v.known
             || array(select jsonb_each_text.value from jsonb_each_text(v.abbreviations))
             || array(select e from jsonb_each(v.acronyms) as a, jsonb_array_elements_text(a.value) as e), ' '), ' ')) as w
          where w <> ''
          group by w),
       used as materialized (
         select x.word, count(*)::integer as uses
           from (select w.plate_id, w.ord, w.word from written w
                 union
                 select t.plate_id, t.ord, u from public.plate_terms t
                  cross join lateral unnest(string_to_array(t.norm, ' ')) as u
                  where u <> '' and t.lang is distinct from 'la') x
          group by x.word),
       -- (a misprint: five letters or more, one or two uses, one letter or a sound away from a word used a hundred
       -- times more; the words one letter apart share a form with one letter less, plate_deletions())
       frequent as materialized (
         select u.word, u.uses, public.plate_sound(u.word) as sound from used u
          where u.uses >= 100 and u.word !~ '[0-9]'),
       rare as materialized (
         select u.word, u.uses, public.plate_sound(u.word) as sound from used u
          where u.uses between 1 and 2 and length(u.word) >= 5 and u.word !~ '[0-9]'
            and not exists (select from vocabulary_words vw where vw.word = u.word)),
       rare_keys as materialized (
         select r.word, r.uses, k from rare r cross join lateral unnest(public.plate_deletions(r.word)) as k),
       frequent_keys as materialized (
         select f.word, f.uses, k from frequent f cross join lateral unnest(public.plate_deletions(f.word)) as k),
       misprints as materialized (
         select r.word from rare r join frequent f on f.sound = r.sound and f.word <> r.word and f.uses >= 100 * r.uses
         union
         select x.word
           from (select distinct r.word, f.word as near
                   from rare_keys r join frequent_keys f on f.k = r.k and f.word <> r.word and f.uses >= 100 * r.uses) x
          where public.plate_edit_distance(x.word, x.near) = 1),
       forms as (
         select distinct on (f.word) f.word, f.form
           from (select w.word, w.form, count(*) as n from written w group by w.word, w.form) f
          order by f.word, f.n desc, f.form collate "C"),
       fresh as materialized (
         select coalesce(u.word, vw.word) as word, coalesce(u.uses, 0) as uses,
                nullif(f.form, coalesce(u.word, vw.word)) as display,
                coalesce(vw.known, false) as known
           from used u
           full join vocabulary_words vw on vw.word = u.word
           left join forms f on f.word = coalesce(u.word, vw.word)
          where not exists (select from misprints m where m.word = coalesce(u.word, vw.word))),
       gone as (
         delete from public.plate_spellings s where not exists (select from fresh f where f.word = s.word)),
       moved as (
         update public.plate_spellings s set uses = f.uses, display = f.display, known = f.known
           from fresh f
          where f.word = s.word
            and (s.uses, s.display, s.known) is distinct from (f.uses, f.display, f.known))
  insert into public.plate_spellings (word, sound, grams, uses, display, known)
  select f.word, public.plate_sound(f.word), public.plate_grams(f.word), f.uses, f.display, f.known
    from fresh f
   where not exists (select from public.plate_spellings s where s.word = f.word);
  return jsonb_build_object(
    'words', cardinality(changed),
    'books', (select coalesce(jsonb_agg(b.id order by b.position, b.id collate "C"), '[]'::jsonb)
                from public.plate_books b
               where exists (select from public.plates p where p.book_id = b.id and p.title_words is null)
                  or exists (select from public.plate_terms t join public.plates p on p.id = t.plate_id
                              where p.book_id = b.id and t.words is null)));
end;
$$;

-- How many words of plate_words no term uses: an import that removed plates and stopped before refresh_plate_words()
-- (their words would stay in the dictionary of the corrections). One pass over the words of the terms, as
-- refresh_plate_words() makes them.
create function public.plate_unused_words()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  with used as materialized (
    select distinct w
      from public.plate_terms t cross join lateral unnest(string_to_array(t.norm, ' ')) as w
     where w <> '')
  select count(*)::integer from public.plate_words x where not exists (select from used u where u.w = x.word);
$$;

-- After refresh_plate_words(): the singulars of at most `max_terms` terms of a book that lack them, and its titles once
-- no term is left. Returns { written, left }; the importer calls it again until `left` is 0.
create function public.index_plate_terms(book_id text, max_terms integer default 5000)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
  left_over integer;
begin
  if exists (select from public.plate_terms t join public.plates p on p.id = t.plate_id
              left join lateral unnest(string_to_array(t.norm, ' ')) as w on true
              where p.book_id = index_plate_terms.book_id and t.words is null
                and (t.norm is null or w is not null and not exists (select from public.plate_words x where x.word = w)))
  then
    raise exception 'index_plate_terms: % has terms or words that are not up to date', index_plate_terms.book_id
      using errcode = '22023';
  end if;
  -- (plate_words.root is plate_root() of each word: the same as plate_roots(norm), a lookup per word)
  with todo as (
    select y.plate_id, y.ord from public.plate_terms y join public.plates p on p.id = y.plate_id
     where p.book_id = index_plate_terms.book_id and y.words is null
     order by y.plate_id, y.ord
     limit greatest(coalesce(max_terms, 5000), 1))
  update public.plate_terms t
     set (words, heads) = (select r.w, public.plate_word_heads(r.w)
                             from (select coalesce(array_agg(x.root order by u.i), '{}') as w
                                     from unnest(string_to_array(t.norm, ' ')) with ordinality as u (w, i)
                                     join public.plate_words x on x.word = u.w) r)
    from todo
   where t.plate_id = todo.plate_id and t.ord = todo.ord;
  get diagnostics n = row_count;
  select count(*) into left_over
    from public.plate_terms y join public.plates p on p.id = y.plate_id
   where p.book_id = index_plate_terms.book_id and y.words is null;
  if left_over = 0 then
    update public.plates p
       set (title_words, title_heads, context_words) =
           (select r.w, public.plate_word_heads(r.w),
                   array(select distinct c
                           from (select unnest(r.w) as c
                                 union all
                                 select unnest(t.words) from public.plate_terms t where t.plate_id = p.id) x
                          order by c)
              from (select public.plate_roots(public.plate_normalize(coalesce(p.title, ''))) as w) r)
     where p.book_id = index_plate_terms.book_id and p.title_words is null;
  end if;
  return jsonb_build_object('written', n, 'left', left_over);
end;
$$;

-- Importer writes (service_role only) --------------------------------------------------------------------------------

-- The hashes of what is saved: { books: { id: hash }, vocabulary: hash | null, plates: { id: hash } }.
create function public.plate_import_state()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'books', (select coalesce(jsonb_object_agg(b.id, b.hash), '{}'::jsonb) from public.plate_books b),
    'vocabulary', (select v.hash from public.plate_vocabulary v order by v.id limit 1),
    'plates', (select coalesce(jsonb_object_agg(p.id, p.hash), '{}'::jsonb) from public.plates p));
$$;

-- c = { books: [{ id, title, shortTitle, edition, language, subject, position, hash }], vocabulary: { id,
-- abbreviations, synonyms: [[current, former]], optional, exclusive, qualifiers, acronyms, known, functionWords,
-- distinctive, related, hash } }. A vocabulary with another
-- hash leaves every term to be normalized again (normalize_plate_terms()). Returns whether anything changed.
create function public.save_plate_catalog(c jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := c -> 'vocabulary';
  n integer := 0;
  m integer := 0;
begin
  if jsonb_typeof(c -> 'books') is distinct from 'array' or jsonb_typeof(v) is distinct from 'object'
     or jsonb_typeof(v -> 'synonyms') is distinct from 'array' or jsonb_typeof(v -> 'abbreviations') is distinct from 'object'
     or jsonb_typeof(v -> 'optional') is distinct from 'array' or jsonb_typeof(v -> 'exclusive') is distinct from 'array'
     or jsonb_typeof(v -> 'qualifiers') is distinct from 'array'
     or jsonb_typeof(v -> 'acronyms') is distinct from 'object' or jsonb_typeof(v -> 'known') is distinct from 'array'
     or jsonb_typeof(v -> 'functionWords') is distinct from 'array'
     or jsonb_typeof(v -> 'distinctive') is distinct from 'array'
     or jsonb_typeof(v -> 'related') is distinct from 'object' then
    raise exception 'save_plate_catalog: c needs books and a vocabulary' using errcode = '22023';
  end if;
  insert into public.plate_books as b (id, title, short_title, edition, language, subject, position, hash)
  select x.id, x.title, x."shortTitle", x.edition, x.language, x.subject, x.position, x.hash
    from jsonb_to_recordset(c -> 'books') as x (id text, title text, "shortTitle" text, edition text, language text,
                                               subject text, position integer, hash text)
  on conflict (id) do update set
    title = excluded.title, short_title = excluded.short_title, edition = excluded.edition,
    language = excluded.language, subject = excluded.subject, position = excluded.position, hash = excluded.hash
   where b.hash is distinct from excluded.hash or b.position is distinct from excluded.position;
  get diagnostics n = row_count;
  if (select x.hash from public.plate_vocabulary x where x.id = v ->> 'id') is distinct from v ->> 'hash' then
    delete from public.plate_vocabulary x where x.id <> v ->> 'id';
    insert into public.plate_vocabulary as x
      (id, abbreviations, synonym_current, synonym_former, optional, exclusive, qualifiers, acronyms, known,
       function_words, distinctive, related, hash)
    values (v ->> 'id', v -> 'abbreviations',
            array(select e ->> 0 from jsonb_array_elements(v -> 'synonyms') with ordinality as s (e, i) order by i),
            array(select e ->> 1 from jsonb_array_elements(v -> 'synonyms') with ordinality as s (e, i) order by i),
            array(select jsonb_array_elements_text(v -> 'optional')), v -> 'exclusive',
            array(select jsonb_array_elements_text(v -> 'qualifiers')), v -> 'acronyms',
            array(select jsonb_array_elements_text(v -> 'known')),
            array(select jsonb_array_elements_text(v -> 'functionWords')),
            array(select jsonb_array_elements_text(v -> 'distinctive')), v -> 'related', v ->> 'hash')
    on conflict (id) do update set
      abbreviations = excluded.abbreviations, synonym_current = excluded.synonym_current,
      synonym_former = excluded.synonym_former, optional = excluded.optional, exclusive = excluded.exclusive,
      qualifiers = excluded.qualifiers, acronyms = excluded.acronyms, known = excluded.known,
      function_words = excluded.function_words, distinctive = excluded.distinctive, related = excluded.related,
      hash = excluded.hash;
    update public.plate_terms t set norm = null, words = null, heads = null
     where t.norm is not null or t.words is not null;
    update public.plates p set title_words = null, title_heads = null where p.title_words is not null;
    m := 1;
  end if;
  return n + m > 0;
end;
$$;

-- items = [{ id, bookId, slug, plateCode, printedPage, pdfPage, title, section, imageKey, thumbKey, width, height,
-- marks, terms: [{ text, place, marks, number?, abbr?, lang?, display?, shared? }], hash }], at most 500. A plate whose
-- hash did not change is not touched; the terms of one that did are not searchable until index_plate_terms(). Returns
-- the ids it wrote.
create function public.save_plates(items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  x jsonb;
  written jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(items) is distinct from 'array' then
    raise exception 'save_plates: items has to be an array' using errcode = '22023';
  end if;
  if jsonb_array_length(items) > 500 then
    raise exception 'save_plates: at most 500 plates per call' using errcode = '22023';
  end if;
  for x in select e from jsonb_array_elements(items) as e loop
    if (select p.hash from public.plates p where p.id = x ->> 'id') is not distinct from x ->> 'hash' then
      continue;
    end if;
    if jsonb_typeof(x -> 'marks') is distinct from 'array' or jsonb_typeof(x -> 'terms') is distinct from 'array' then
      raise exception 'save_plates: % needs marks and terms', x ->> 'id' using errcode = '22023';
    end if;
    insert into public.plates as p
      (id, book_id, slug, plate_code, printed_page, pdf_page, title, section, image_key, thumb_key, width, height,
       marks, title_words, hash)
    values (x ->> 'id', x ->> 'bookId', x ->> 'slug', x ->> 'plateCode', (x ->> 'printedPage')::integer,
            (x ->> 'pdfPage')::integer, x ->> 'title', x ->> 'section', x ->> 'imageKey', x ->> 'thumbKey',
            (x ->> 'width')::integer, (x ->> 'height')::integer, x -> 'marks', null, x ->> 'hash')
    on conflict (id) do update set
      book_id = excluded.book_id, slug = excluded.slug, plate_code = excluded.plate_code,
      printed_page = excluded.printed_page, pdf_page = excluded.pdf_page, title = excluded.title,
      section = excluded.section, image_key = excluded.image_key, thumb_key = excluded.thumb_key,
      width = excluded.width, height = excluded.height, marks = excluded.marks, title_words = null,
      title_heads = null, hash = excluded.hash;
    delete from public.plate_terms t where t.plate_id = x ->> 'id';
    insert into public.plate_terms (plate_id, ord, text, place, marks, in_image, number, abbr, lang, display, shared,
                                    spelled, norm, words)
    select x ->> 'id', (e.i - 1)::integer, e.v ->> 'text', e.v ->> 'place',
           array(select jsonb_array_elements_text(e.v -> 'marks')::integer),
           exists (select from jsonb_array_elements(x -> 'marks') m
                    where m ->> 'kind' in ('label', 'number', 'abbr')
                      and (m -> 'id') in (select jsonb_array_elements(e.v -> 'marks'))),
           e.v ->> 'number', e.v ->> 'abbr', e.v ->> 'lang', e.v ->> 'display',
           coalesce((e.v ->> 'shared')::boolean, false), public.plate_spelled(e.v ->> 'text'),
           public.plate_normalize(e.v ->> 'text'), null
      from jsonb_array_elements(x -> 'terms') with ordinality as e (v, i);
    written := written || to_jsonb(x ->> 'id');
  end loop;
  return written;
end;
$$;

-- keep = { plates: [id], books: [id] }: what is not there goes (a book only when no plate is left in it). Returns
-- { plates, books, normalize, refresh }: how many plates and books it removed, the books with terms to normalize and
-- whether the words have to be brought up to date (refresh_plate_words() and index_plate_terms()): also when an
-- earlier import removed plates and stopped before that. Removing plates leaves every title to index again, as
-- refresh_plate_words() does when a word goes, so that an import cut before the words is pending
-- (release_plate_changes()) even when every word is still used by some term: the dictionary of the corrections would
-- keep the uses and the spellings of the plates that went.
create function public.prune_plates(keep jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  plates_out integer;
  books_out integer;
begin
  if jsonb_typeof(keep -> 'plates') is distinct from 'array' or jsonb_typeof(keep -> 'books') is distinct from 'array' then
    raise exception 'prune_plates: keep needs the arrays plates and books' using errcode = '22023';
  end if;
  delete from public.plates p where p.id not in (select jsonb_array_elements_text(keep -> 'plates'));
  get diagnostics plates_out = row_count;
  if plates_out > 0 then
    update public.plates p set title_words = null, title_heads = null where p.title_words is not null;
  end if;
  delete from public.plate_books b
   where b.id not in (select jsonb_array_elements_text(keep -> 'books'))
     and not exists (select from public.plates p where p.book_id = b.id);
  get diagnostics books_out = row_count;
  return jsonb_build_object(
    'plates', plates_out,
    'books', books_out,
    'normalize', (select coalesce(jsonb_agg(b.id order by b.position, b.id collate "C"), '[]'::jsonb)
                    from public.plate_books b
                   where exists (select from public.plate_terms t join public.plates p on p.id = t.plate_id
                                  where p.book_id = b.id and t.norm is null)),
    'refresh', plates_out > 0 or exists (select from public.plate_terms t where t.words is null)
               or exists (select from public.plates p where p.title_words is null)
               or public.plate_unused_words() > 0);
end;
$$;

-- Reads (API) --------------------------------------------------------------------------------------------------------

-- The books with how many plates each has: [{ id, title, shortTitle, edition, language, subject, plateCount }].
create function public.plate_books()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', b.id, 'title', b.title, 'shortTitle', b.short_title, 'edition', b.edition, 'language', b.language,
           'subject', b.subject, 'plateCount', (select count(*) from public.plates p where p.book_id = b.id))
         order by b.position, b.id collate "C"), '[]'::jsonb)
    from public.plate_books b;
$$;

-- A plate with every mark and term, as `GET /api/plates/:id` gives it; null if there is none. The images go as
-- `{ "media": key }`, which the Worker signs without parsing the rest.
create function public.plate_detail(plate_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'id', p.id, 'bookId', p.book_id, 'bookTitle', b.title, 'bookShortTitle', b.short_title,
           'edition', b.edition, 'plateCode', p.plate_code, 'printedPage', p.printed_page, 'title', p.title,
           'section', p.section,
           'image', jsonb_build_object('media', p.image_key, 'width', p.width, 'height', p.height),
           'thumb', jsonb_build_object('media', p.thumb_key),
           'marks', p.marks,
           'terms', coalesce((
             select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                      'text', t.text, 'place', t.place, 'marks', to_jsonb(t.marks), 'number', t.number,
                      'abbr', t.abbr, 'lang', t.lang, 'display', t.display))
                    order by t.ord)
               from public.plate_terms t where t.plate_id = p.id), '[]'::jsonb))
    from public.plates p
    join public.plate_books b on b.id = p.book_id
   where p.id = plate_detail.plate_id;
$$;

-- Whether `q` (singulars) is in `t`: each word as a word of t, the last also as the beginning of one (unless
-- `whole`; a last single letter begins a word other than the earlier ones of q), the optional ones of a query of two
-- words or more may be missing.
create function public.plate_words_match(q text[], t text[], optional text[], whole boolean default false)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select not exists (
    select from unnest(q) with ordinality as x (w, i)
     where not (x.w = any (t)
                or (x.i = cardinality(q) and not whole
                    and exists (select from unnest(t) as y (u)
                                 where starts_with(y.u, x.w)
                                   and (y.u = x.w or length(x.w) > 1 or not (y.u = any (q[1:cardinality(q) - 1]))))))
       and not (cardinality(q) > 1 and x.w = any (optional)));
$$;

-- What else a search goes by, for the line under the box («Resultados de «teres major» y sus sinónimos: …»): with an
-- acronym of two meanings or more, each meaning ({ kind: 'acronym', names }); else the vocabulary's synonyms of
-- `query`, those of its phrases and, word by word, the forms some atlas writes («teres magnus» is in none)
-- ({ kind: 'synonyms', names }: at most 6, null with fewer than two names counting the query). A head word that did
-- not change goes accented as the labels write it, and so a word that changed when a term not in Latin writes the
-- combination («cúbito»); when only Latin does, the changed word goes as it is («fossa poplitea») and the head, in Latin
-- if every other word changed («musculus deltoideus», but «nervio cubital»). `typed` is what was searched, as corrected, never among the names; `norms`, the
-- meanings plate_variants() gave it, in its order.
create function public.plate_synonyms(typed text, norms text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  heads constant text[] := array['musculo', 'musculos', 'arteria', 'arterias', 'vena', 'venas', 'nervio', 'nervios',
                                 'hueso', 'huesos', 'ligamento', 'ligamentos'];
  latin constant jsonb := '{"musculo": "musculus", "musculos": "musculi", "nervio": "nervus", "nervios": "nervi",
                            "hueso": "os", "huesos": "ossa", "ligamento": "ligamentum", "ligamentos": "ligamenta",
                            "arterias": "arteriae", "venas": "venae"}';
  typed_n text := public.plate_normalize(typed, false);
  n text;
  words text[];
  roots text[];
  former text[];
  current text[];
  combos text[] := array[''];
  names text[];
  shown text[];
  c text;
  cw text[];
  changed text[];
  lows text[];
  written text[];
  spanish boolean[];
  in_latin boolean;
  in_spanish boolean;
  k integer;
begin
  if cardinality(norms) > 1 then
    return jsonb_build_object('kind', 'acronym', 'names',
      coalesce((select jsonb_agg((select string_agg(case when u.w ~ '^([ivx]{1,4}|ncx?)$' then upper(u.w)
                                                else coalesce(s.display, u.w) end, ' ' order by u.i)
                           from unnest(string_to_array(x.n, ' ')) with ordinality as u (w, i)
                           left join public.plate_spellings s on s.word = u.w) order by x.i)
         from unnest(norms) with ordinality as x (n, i)
        where x.n <> typed_n), '[]'::jsonb));
  end if;
  n := coalesce(norms[1], '');
  if n = '' then
    return null;
  end if;
  select y.synonym_former, y.synonym_current into former, current from public.plate_vocabulary y order by y.id limit 1;
  words := string_to_array(n, ' ');
  names := array[n] || array(select replace(n, x.c, x.v)
                               from (select p.c, p.v, p.i, min(p.i) over (partition by p.c) as f
                                       from unnest(current, former) with ordinality as p (c, v, i)
                                      where strpos(p.c, ' ') > 0 or strpos(p.v, ' ') > 0) x
                              where strpos(' ' || n || ' ', ' ' || x.c || ' ') > 0
                              order by x.f, x.i);
  shown := array(select (select string_agg(case when u.w ~ '^([ivx]{1,4}|ncx?)$' then upper(u.w)
                                                else coalesce(s.display, u.w) end, ' ' order by u.i)
                           from unnest(string_to_array(x.n, ' ')) with ordinality as u (w, i)
                           left join public.plate_spellings s on s.word = u.w)
                   from unnest(names) with ordinality as x (n, i) order by x.i);
  for k in 1 .. cardinality(words) loop
    combos := array(select btrim(a.c || ' ' || o.w)
                      from unnest(combos) with ordinality as a (c, i),
                           (select words[k] as w, 0::bigint as j
                            union all
                            select p.v, p.i from unnest(current, former) with ordinality as p (c, v, i)
                             where p.c = words[k] and strpos(p.c, ' ') = 0 and strpos(p.v, ' ') = 0) o
                     order by a.i, o.j limit 200);
  end loop;
  roots := public.plate_roots(n);
  -- (a combination is shown only when some term writes it, with its changed words in the text: the terms with the words
  -- found and some word a combination changes, each normalized once)
  changed := array(select distinct u.w
                     from unnest(combos) as x (c), unnest(string_to_array(x.c, ' ')) with ordinality as u (w, i)
                    where u.w <> words[u.i]);
  if cardinality(changed) > 0 then
    select coalesce(array_agg(t.low), '{}'), coalesce(array_agg(' ' || public.plate_normalize(t.text, false) || ' '), '{}'),
           coalesce(array_agg(t.lang is distinct from 'la'), '{}')
      into lows, written, spanish
      from (select t.text, t.lang, extensions.unaccent(lower(t.text)) as low
              from public.plate_terms t where t.words @> roots offset 0) t
     where exists (select from unnest(changed) as x where strpos(t.low, x) > 0);
  end if;
  foreach c in array combos loop
    cw := string_to_array(c, ' ');
    continue when c = n or cardinality(cw) > 6;
    changed := array(select cw[i] from generate_subscripts(cw, 1) as i where cw[i] <> words[i]);
    select bool_or(t.es) into in_spanish
      from unnest(lows, written, spanish) as t (low, w, es)
     where strpos(t.w, ' ' || c || ' ') > 0
       and not exists (select from unnest(changed) as x where strpos(t.low, x) = 0);
    continue when in_spanish is null;
    in_latin := not in_spanish
                and exists (select from generate_subscripts(cw, 1) as i where not (words[i] = any (heads)))
                and not exists (select from generate_subscripts(cw, 1) as i
                                 where not (words[i] = any (heads)) and cw[i] = words[i]);
    names := names || c;
    shown := shown || (select string_agg(
                         case when in_latin and u.w = words[u.i] and u.w = any (heads) then coalesce(latin ->> u.w, u.w)
                              when u.w ~ '^([ivx]{1,4}|ncx?)$' then upper(u.w)
                              when u.w = words[u.i] and u.w = any (heads) then coalesce(s.display, u.w)
                              when u.w <> words[u.i] and in_spanish then coalesce(s.display, u.w)
                              else u.w end, ' ' order by u.i)
                         from unnest(cw) with ordinality as u (w, i)
                         left join public.plate_spellings s on s.word = u.w);
  end loop;
  return (with first as (select distinct on (x.n) x.n, x.s, x.i
                           from unnest(names, shown) with ordinality as x (n, s, i)
                          order by x.n, x.i)
          select case when count(*) >= 2
                      then jsonb_build_object('kind', 'synonyms', 'names',
                             coalesce((select jsonb_agg(z.s order by z.i)
                                         from (select y.s, y.i from first y where y.n <> typed_n
                                                order by y.i limit 6) z), '[]'::jsonb))
                 end
            from first);
end;
$$;

-- `GET /api/plates/search`: the plates where `query` is written, best first, with the marks of each that the terms
-- found light up. A term found as it is weighs 100, one that starts with the query 80, one that has it 60; an
-- abbreviation 0.9 of that, a caption 0.3, a legend's line whose number is not on this plate half. A plate is worth
-- its best term, plus 2 for each other term at that weight (up to 5), plus 100 when its title names the query.
-- Queries of one or two letters (an abbreviation, a number) are only found as they are, in the terms and in the
-- titles; a query of optional words only needs them all. Only its first 12 words are searched (plate_clip()). A word
-- that is not in the atlases is corrected first (plate_correct(): `corrected` says what was searched; when what is
-- corrected finds nothing and what was typed does, what was typed is searched and `corrected` is null), and an acronym
-- with two meanings searches both (plate_variants(): each term weighs the best that any of them gives). A last word
-- of a single letter that is not a function word is searched in two layers: first the plates where it is a whole word
-- in a label, a legend's line or an abbreviation («músculo v»: «V»), then, below them, the rest of those where it
-- begins a word («vasto»), each layer best first and worth what that layer finds; both are found plates, also for the
-- threshold of the similar ones. After the plates found, the similar ones (`similar`: true, counted in `similar`):
-- plates where no term has every word, found by relaxing the query (plate_search_part()), only when fewer than 5 plates
-- of the subject match it in a label, a legend's line or an abbreviation (not only in a title nor a caption); of each,
-- the terms that weigh the most. `books` filters the list; `books` in the result counts every book of the subject, for the
-- filters: in `count` the plates found, in `similar` the similar ones. `synonyms`: plate_synonyms(). `literal` searches
-- what was typed, without correcting it («Buscar en cambio «conduto torácico»»): the rest (abbreviations, synonyms,
-- acronyms, plurals, similar results) as always, and `corrected` is null.
create function public.search_plates(query text, books text[] default null, subject text default null,
                                     after integer default 0, max_results integer default 24,
                                     literal boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
      select s.*, p.book_id from scored s
        join public.plates p on p.id = s.id
        join public.plate_books b on b.id = p.book_id
       where $1::text is null or b.subject = $1
    ),
    shown as (select c.* from counted c where $2::text[] is null or c.book_id = any ($2)),
    total as (select count(*) as n, count(*) filter (where is_similar) as similar_n from shown),
    page as (
      select s.id, s.score, s.is_similar, s.layer from shown s
       order by s.is_similar, s.layer, s.score desc, s.id collate "C" offset $3 limit $4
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
                 order by pg.is_similar, pg.layer, pg.score desc, pg.id collate "C"), '[]'::jsonb)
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
$$;

-- For the review of a publication: how many plates the draft adds, changes and removes, how many books change,
-- whether the vocabulary does, and how many of its terms and plates are not searchable yet and of its words no term
-- uses (an import that stopped before the end: publish_release() refuses the draft while there are any).
create function public.release_plate_changes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if to_regclass('draft.plates') is null then
    return jsonb_build_object('added', 0, 'changed', 0, 'removed', 0, 'books', 0, 'vocabulary', false,
                              'pendingTerms', 0, 'pendingPlates', 0, 'unusedWords', 0);
  end if;
  execute $sql$
    select jsonb_build_object(
      'added', count(*) filter (where p.id is null),
      'changed', count(*) filter (where p.id is not null and d.id is not null and p.hash <> d.hash),
      'removed', count(*) filter (where d.id is null),
      'books', (select count(*) from draft.plate_books x full join public.plate_books y on y.id = x.id
                 where x.hash is distinct from y.hash or x.position is distinct from y.position),
      'vocabulary', exists (select from draft.plate_vocabulary x full join public.plate_vocabulary y on y.id = x.id
                             where x.hash is distinct from y.hash),
      'pendingTerms', (select count(*) from draft.plate_terms x where x.words is null),
      'pendingPlates', (select count(*) from draft.plates x where x.title_words is null),
      'unusedWords', draft.plate_unused_words())
      from draft.plates d full join public.plates p on p.id = d.id
  $sql$ into result;
  return result;
end;
$$;

-- Publishing also refuses a draft with terms or plates that are not searchable yet. The rest is as in
-- 20261204000000_quiz_answer_version.sql.
create or replace function public.publish_release(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $function$
declare
  fp text;
  rid integer;
  wanted text[];
  missing text;
  found text;
  t record;
  keys_p text;
  keys_d text;
  keys_k text;
  key_of text;
  cmp_p text;
  cmp_d text;
  vals text;
  sets text;
  vjoin text;
  n bigint;
  counts jsonb := '{}'::jsonb;
  dg_draft jsonb;
  dg_public jsonb;
  dg_after jsonb;
  result jsonb;
  draft_schema jsonb;
  seq record;
  uq_table text;
  uq_name text;
  uq_detail text;
begin
  if p is null or jsonb_typeof(p) <> 'object'
     or jsonb_typeof(p -> 'fingerprint') is distinct from 'string'
     or jsonb_typeof(p -> 'title') is distinct from 'string'
     or length(btrim(p ->> 'title')) not between 1 and 300
     or jsonb_typeof(p -> 'schemaVersion') is distinct from 'number'
     or jsonb_typeof(p -> 'checks') is distinct from 'object'
     or length((p -> 'checks')::text) > 200000
     or jsonb_typeof(p -> 'by') is distinct from 'string'
     or length(btrim(p ->> 'by')) not between 1 and 320
     or (p ? 'marks' and jsonb_typeof(p -> 'marks') is distinct from 'array') then
    raise exception 'publish_release: invalid' using errcode = 'P0422',
      detail = 'p needs fingerprint, title, schemaVersion, checks and by';
  end if;
  if not exists (select from pg_catalog.pg_namespace where nspname = 'draft') then
    raise exception 'publish_release: drift' using errcode = 'P0422', detail = 'there is no draft schema';
  end if;

  -- One publication (or undoing) at a time. Nothing else writes the content meanwhile (imports to the draft, a
  -- `npm run unpublish`, reset_draft() wait for it); the students' reads do not wait. Public first, as unpublish does.
  perform pg_advisory_xact_lock(hashtextextended('public.publish_release', 0));
  -- (the tables it publishes, worked out once: release_tables() reads the catalog)
  drop table if exists pg_temp.release_t;
  create temporary table release_t on commit drop as select * from public.release_tables();
  execute 'lock table '
          || (select string_agg(format('public.%I', x.tbl), ', ' order by x.ord) from pg_temp.release_t x)
          || ', public.unpublished_note_versions in share row exclusive mode';
  execute 'lock table '
          || (select string_agg(format('draft.%I', x.tbl), ', ' order by x.ord) from pg_temp.release_t x)
          || ' in share row exclusive mode';

  -- One pass over each schema: the fingerprint the panel showed, and public's digests before publishing.
  dg_draft := public.release_digests('draft');
  dg_public := public.release_digests('public');
  fp := public.release_digests_fingerprint(dg_public, dg_draft);
  if p ->> 'fingerprint' is distinct from fp then
    raise exception 'publish_release: fingerprint' using errcode = 'P0409',
      detail = 'the draft or what is published changed since the panel showed it';
  end if;
  select string_agg(d.name || ' ' || d.problem, '; ') into found from public.draft_drift() d;
  if found is not null then
    raise exception 'publish_release: drift' using errcode = 'P0422', detail = found;
  end if;
  draft_schema := (select m.value from draft.content_meta m where m.key = 'schema_version');
  if draft_schema is distinct from p -> 'schemaVersion' then
    raise exception 'publish_release: schema_version' using errcode = 'P0422',
      detail = format('the draft is of version %s and the Worker understands %s',
                      coalesce(draft_schema::text, 'none'), p ->> 'schemaVersion');
  end if;
  wanted := array['phone', 'answers']
            || coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p -> 'marks', '[]')) as x),
                        '{}');
  select string_agg(w, ', ' order by w) into missing
    from (select distinct w from unnest(wanted) w) w
   where not exists (select from public.release_marks m where m.fingerprint = fp and m.mark = w.w);
  if missing is not null then
    raise exception 'publish_release: marks' using errcode = 'P0422', detail = missing;
  end if;
  if (p -> 'checks' -> 'blocking') is distinct from '0'::jsonb
     or (p -> 'checks' -> 'ready') is distinct from 'true'::jsonb then
    raise exception 'publish_release: blocked' using errcode = 'P0422',
      detail = 'the review list has rules that stop it, or it is not done';
  end if;

  -- What the database checks again by itself: nothing of content/unpublished.json (the list the draft was imported
  -- with) goes back to the site, and IMAIOS is never published.
  with u as (
    select x ->> 'kind' as kind, x ->> 'id' as id
      from jsonb_array_elements(coalesce((select m.value from draft.content_meta m where m.key = 'unpublished'),
                                         '[]'::jsonb)) as x
  )
  select string_agg(u.kind || ' ' || u.id, ', ' order by u.kind, u.id) into found from u
   where (u.kind = 'note' and exists (select from draft.notes n where n.id = u.id or n.code = u.id or n.slug = u.id))
      or (u.kind = 'quiz' and exists (select from draft.quizzes z where z.id = u.id))
      or (u.kind = 'deck' and exists (select from draft.anki_decks k where k.id = u.id or k.name = u.id))
      or (u.kind = 'image'
          and (exists (select from draft.notes n where strpos(n.document ->> 'html', u.id) > 0)
               or exists (select from draft.anki_cards c
                           where strpos(c.front_html, u.id) > 0 or strpos(c.back_html, u.id) > 0)
               or exists (select from draft.quiz_questions q where strpos(q.document::text, u.id) > 0)));
  if found is not null then
    raise exception 'publish_release: unpublished' using errcode = 'P0422', detail = found;
  end if;
  select string_agg(x, ', ' order by x) into found from (
    select 'card ' || coalesce(d.code, d.guid) as x
      from draft.anki_notes d left join public.anki_notes o on o.guid = d.guid
     where o.hash is distinct from d.hash
       and (d.fields::text ~* 'imaios' or array_to_string(d.tags, ' ') ~* 'imaios')
    union all
    select 'article ' || d.id from draft.notes d left join public.notes o on o.id = d.id
     where o.hash is distinct from d.hash and d.document::text ~* 'imaios'
    union all
    select 'test ' || d.id from draft.quizzes d left join public.quizzes o on o.id = d.id
     where o.hash is distinct from d.hash
       and (d.title ~* 'imaios' or d.document::text ~* 'imaios'
            or exists (select from draft.quiz_questions q where q.quiz_id = d.id and q.document::text ~* 'imaios'))
    union all
    select 'deck ' || d.id from draft.anki_decks d left join public.anki_decks o on o.id = d.id
     where o.name is distinct from d.name and d.name ~* 'imaios'
    limit 20) z;
  if found is not null then
    raise exception 'publish_release: imaios' using errcode = 'P0422', detail = found;
  end if;
  -- «Atlas anatomía»: a term or a plate that is not searchable yet, or words of plates that are gone (an import that
  -- stopped before the end), would go to the students as they are.
  found := nullif(concat_ws(', ',
             (select nullif(count(*), 0) || ' terms' from draft.plate_terms x where x.words is null),
             (select nullif(count(*), 0) || ' plates' from draft.plates x where x.title_words is null),
             nullif(draft.plate_unused_words(), 0) || ' unused words'), '');
  if found is not null then
    raise exception 'publish_release: plates' using errcode = 'P0422', detail = found;
  end if;
  -- (a draft equal to what is published, `empty`, is known by what the writing below does: it changes nothing, and
  -- the whole publication goes back)

  rid := coalesce((select max(r.id) from public.releases r), 0) + 1;
  -- Only the last publication can be undone: the «before» of the older ones is not needed any more.
  delete from public.release_changes where true;
  insert into public.releases (id, status, title, schema_version, fingerprint, before_fingerprint, before_digests,
                               shape, checks, published_by)
  values (rid, 'published', btrim(p ->> 'title'), (p ->> 'schemaVersion')::integer, fp,
          public.release_digests_fingerprint(dg_public), dg_public, public.release_shape(), p -> 'checks',
          btrim(p ->> 'by'));

  -- The versions (docs/plan/areas/publicacion-y-anuncios.md, section 3), decided here against what is published, not
  -- copied from the draft (where each import gave its own). An article keeps its version if what the reader sees did
  -- not change (its version_hash); if it did, the next one after the highest it ever had, also through a publication
  -- that was undone, so that a number is never given twice. An article that comes back (taken off with npm run
  -- unpublish) goes on from the version it had. A question goes up when its document changes; its answer version
  -- (the version since which its answer is the same) moves with it only when what it asks or its answer changed.
  drop table if exists pg_temp.release_v_notes, pg_temp.release_v_quiz_questions;
  create temporary table release_v_notes on commit drop as
  select d.id,
         case when d.version_hash is null then null
              when b.version is not null and b.version_hash is not distinct from d.version_hash then b.version
              else greatest(coalesce(b.version, 0), coalesce(h.version, 0)) + 1 end as version,
         case when d.version_hash is null then null
              when b.version is not null and b.version_hash is not distinct from d.version_hash then b.published_at
              else coalesce(b.published_at, h.published_at, now()) end as published_at,
         case when d.version_hash is null then null
              when b.version is not null and b.version_hash is not distinct from d.version_hash then b.version_at
              else now() end as version_at
    from draft.notes d
    left join public.notes o on o.id = d.id
    left join public.unpublished_note_versions k on o.id is null and k.note_id = d.id
    left join public.release_versions h on h.kind = 'note' and h.key = d.id
    cross join lateral (
      select case when o.id is not null then o.version else k.version end as version,
             case when o.id is not null then o.version_hash else k.version_hash end as version_hash,
             case when o.id is not null then o.published_at else k.published_at end as published_at,
             case when o.id is not null then o.version_at else k.version_at end as version_at
    ) b;
  create temporary table release_v_quiz_questions on commit drop as
  select d.quiz_id, d.id,
         case when o.id is not null and o.document = d.document then o.version
              else greatest(coalesce(o.version, 0), coalesce(h.version, 0)) + 1 end as version,
         case when o.id is not null and o.document = d.document then o.answer_version
              -- (a version above the published one was given by a publication that was undone, and its answers may
              -- be to another key: from here on they do not count either)
              when o.id is not null and coalesce(h.version, 0) <= o.version
                   and public.release_question_class(o.document, d.document) <> 'answer'
                then o.answer_version
              else greatest(coalesce(o.version, 0), coalesce(h.version, 0)) + 1 end as answer_version
    from draft.quiz_questions d
    left join public.quiz_questions o on o.quiz_id = d.quiz_id and o.id = d.id
    left join public.release_versions h on h.kind = 'question' and h.key = d.quiz_id || '/' || d.id;
  -- (a temporary table has no statistics until it is analyzed: the joins below would guess its size)
  analyze pg_temp.release_v_notes;
  analyze pg_temp.release_v_quiz_questions;

  -- Revisión de cero (1.7, parte 3): the writing, in a block that says which key collided if a value that has to be
  -- unique (a slug, a code) goes from a piece that leaves or changes to one that comes in.
  begin
  -- An article that comes back would take its version from unpublished_note_versions (its trigger, step 1.5): it was
  -- decided above, so that row goes now (and comes back if the publication is undone).
  with x as (
    delete from public.unpublished_note_versions k
     where exists (select from draft.notes d where d.id = k.note_id)
       and not exists (select from public.notes o where o.id = k.note_id)
    returning k.*
  )
  insert into public.release_changes (release_id, table_name, op, key, before)
  select rid, 'unpublished_note_versions', 'delete', jsonb_build_object('note_id', x.note_id), to_jsonb(x) from x;

  -- 1. What is new, parents first; 2. what changed, parents first (a card that moves to a new deck finds it); 3. what
  -- left, children first (a deck goes after the cards that moved out of it). Each with its «before».
  for t in select * from pg_temp.release_t order by ord loop
    keys_p := (select string_agg(format('p.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k);
    key_of := (select 'jsonb_build_object(' || string_agg(format('%L, x.%I', k, k), ', ') || ')' from unnest(t.pk) k);
    vals := (select string_agg(case when c = any (t.decided) then format('v.%I', c) else format('d.%I', c) end,
                               ', ' order by i)
               from unnest(t.cols) with ordinality as u (c, i));
    vjoin := case when cardinality(t.decided) > 0
                  then format(' left join pg_temp.%I v on %s', 'release_v_' || t.tbl,
                              (select string_agg(format('v.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k))
                  else '' end;
    -- (overriding system value: a content table whose key is an identity takes the draft's values, as the draft gave
    -- them; its sequence is moved after the loops. Revisión de cero, 1.7, parte 3.)
    execute format(
      'with x as (insert into public.%1$I as x (%2$s) overriding system value select %3$s from draft.%1$I d%4$s
                   where not exists (select from public.%1$I p where %5$s) returning x.*)
       insert into public.release_changes (release_id, table_name, op, key)
       select $1, %6$L, ''insert'', %7$s from x',
      t.tbl, (select string_agg(format('%I', c), ', ') from unnest(t.cols) c), vals, vjoin, keys_p, t.tbl, key_of)
      using rid;
    get diagnostics n = row_count;
    counts := jsonb_set(counts, array[t.tbl], jsonb_build_object('insert', n, 'update', 0, 'delete', 0));
  end loop;

  for t in select * from pg_temp.release_t order by ord loop
    keys_p := (select string_agg(format('p.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k);
    key_of := (select 'jsonb_build_object(' || string_agg(format('%L, p.%I', k, k), ', ') || ')' from unnest(t.pk) k);
    cmp_p := (select 'row(' || string_agg(format('p.%I', c), ', ') || ')' from unnest(t.cols) c
               where not (c = any (t.decided)));
    cmp_d := (select 'row(' || string_agg(format('d.%I', c), ', ') || ')' from unnest(t.cols) c
               where not (c = any (t.decided)));
    sets := (select string_agg(format('%I', c), ', ' order by i)
               from unnest(t.cols) with ordinality as u (c, i) where not (c = any (t.pk)));
    if sets is null then
      continue;
    end if;
    vals := (select string_agg(case when c = any (t.decided) then format('v.%I', c) else format('d.%I', c) end,
                               ', ' order by i)
               from unnest(t.cols) with ordinality as u (c, i) where not (c = any (t.pk)));
    vjoin := case when cardinality(t.decided) > 0
                  then format(' left join pg_temp.%I v on %s', 'release_v_' || t.tbl,
                              (select string_agg(format('v.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k))
                  else '' end;
    -- The rows that differ, compared once: their «before» is kept, and the update finds them by those keys.
    execute format(
      'insert into public.release_changes (release_id, table_name, op, key, before)
       select $1, %1$L, ''update'', %2$s, to_jsonb(p)
         from public.%1$I p join draft.%1$I d on %3$s where %4$s is distinct from %5$s',
      t.tbl, key_of, keys_p, cmp_p, cmp_d)
      using rid;
    get diagnostics n = row_count;
    if n > 0 then
      keys_k := (select string_agg(format('k.%1$I = d.%1$I', k), ' and ') from unnest(t.pk) k);
      execute format(
        'update public.%1$I p set (%2$s) = row(%3$s)
           from (select k.* from public.release_changes c
                  cross join lateral jsonb_populate_record(null::public.%1$I, c.key) k
                 where c.release_id = $1 and c.table_name = %1$L and c.op = ''update'') k
           join draft.%1$I d on %4$s%5$s
          where %6$s',
        t.tbl, sets, vals, keys_k, vjoin,
        (select string_agg(format('p.%1$I = k.%1$I', k), ' and ') from unnest(t.pk) k))
        using rid;
    end if;
    counts := jsonb_set(counts, array[t.tbl, 'update'], to_jsonb(n));
  end loop;

  for t in select * from pg_temp.release_t order by ord desc loop
    keys_d := (select string_agg(format('d.%1$I = p.%1$I', k), ' and ') from unnest(t.pk) k);
    key_of := (select 'jsonb_build_object(' || string_agg(format('%L, x.%I', k, k), ', ') || ')' from unnest(t.pk) k);
    execute format(
      'with x as (delete from public.%1$I p where not exists (select from draft.%1$I d where %2$s) returning p.*)
       insert into public.release_changes (release_id, table_name, op, key, before)
       select $1, %3$L, ''delete'', %4$s, to_jsonb(x) from x',
      t.tbl, keys_d, t.tbl, key_of)
      using rid;
    get diagnostics n = row_count;
    counts := jsonb_set(counts, array[t.tbl, 'delete'], to_jsonb(n));
  end loop;
  exception when unique_violation then
    get stacked diagnostics uq_table = table_name, uq_name = constraint_name, uq_detail = pg_exception_detail;
    raise exception 'publish_release: unique' using errcode = 'P0422',
      detail = format('%s (%s): %s', uq_table, uq_name, uq_detail);
  end;

  -- Nothing written (but how the draft was imported, content_meta, which alone is no change: as
  -- draft_pending_changes() and the panel count): the draft is what is published, and everything goes back.
  if not exists (select from jsonb_each(counts) e
                  where e.key <> 'content_meta'
                    and (e.value ->> 'insert')::bigint + (e.value ->> 'update')::bigint
                        + (e.value ->> 'delete')::bigint > 0) then
    raise exception 'publish_release: empty' using errcode = 'P0422', detail = 'the draft is what is published';
  end if;

  -- Revisión de cero (1.7, parte 3): the sequences of the published tables (an identity or serial key) go on after
  -- what came from the draft, in public as in the draft: reset_draft() gives the draft public's, and a draft behind
  -- its own rows would collide with them at the next import.
  for seq in select pg_catalog.pg_get_serial_sequence(format('public.%I', x.tbl), a.attname) as pub,
                    pg_catalog.pg_get_serial_sequence(format('draft.%I', x.tbl), a.attname) as drf
               from pg_temp.release_t x
               join pg_catalog.pg_attribute a on a.attrelid = format('public.%I', x.tbl)::regclass
                and a.attnum > 0 and not a.attisdropped
              where pg_catalog.pg_get_serial_sequence(format('public.%I', x.tbl), a.attname) is not null loop
    if seq.drf is not null then
      execute format('select pg_catalog.setval(%L, greatest(p.last_value, d.last_value), p.is_called or d.is_called)
                        from %s p, %s d', seq.pub, seq.pub, seq.drf);
    end if;
  end loop;

  -- The highest versions, for the next publications (also the ones of what left: if it comes back, it goes on).
  insert into public.release_versions as h (kind, key, version, published_at)
  select 'note', x.id, x.version, x.published_at from (
    select o.id, o.version, o.published_at
      from (select distinct c.key ->> 'id' as id from public.release_changes c
             where c.release_id = rid and c.table_name = 'notes' and c.op in ('insert', 'update')) w
      join public.notes o on o.id = w.id
     where o.version is not null
    union all
    select c.before ->> 'id', (c.before ->> 'version')::integer, (c.before ->> 'published_at')::timestamptz
      from public.release_changes c
     where c.release_id = rid and c.table_name = 'notes' and c.op = 'delete' and c.before ->> 'version' is not null
  ) x
  on conflict (kind, key) do update
    set version = greatest(h.version, excluded.version), published_at = coalesce(h.published_at, excluded.published_at)
  where h.version < excluded.version or h.published_at is null;
  insert into public.release_versions as h (kind, key, version)
  select 'question', x.k, x.version from (
    select o.quiz_id || '/' || o.id as k, o.version
      from (select distinct c.key ->> 'quiz_id' as quiz_id, c.key ->> 'id' as id from public.release_changes c
             where c.release_id = rid and c.table_name = 'quiz_questions' and c.op in ('insert', 'update')) w
      join public.quiz_questions o on o.quiz_id = w.quiz_id and o.id = w.id
    union all
    select (c.before ->> 'quiz_id') || '/' || (c.before ->> 'id'), (c.before ->> 'version')::integer
      from public.release_changes c
     where c.release_id = rid and c.table_name = 'quiz_questions' and c.op = 'delete'
  ) x
  on conflict (kind, key) do update set version = greatest(h.version, excluded.version)
  where h.version < excluded.version;

  -- The draft ends equal to what is published: the versions decided here, and the record of cards moved and taken
  -- out (which each schema writes by itself; reset_draft() copies it the same way).
  update draft.notes d set version = o.version, published_at = o.published_at, version_at = o.version_at
    from public.notes o
   where o.id = d.id and row(d.version, d.published_at, d.version_at) is distinct from
                         row(o.version, o.published_at, o.version_at);
  update draft.quiz_questions d set version = o.version, answer_version = o.answer_version
    from public.quiz_questions o
   where o.quiz_id = d.quiz_id and o.id = d.id
     and row(d.version, d.answer_version) is distinct from row(o.version, o.answer_version);
  delete from draft.anki_card_changes where true;
  insert into draft.anki_card_changes select * from public.anki_card_changes;
  perform pg_catalog.setval('draft.anki_card_change_seq', s.last_value, s.is_called)
     from public.anki_card_change_seq s;

  -- What publishing wrote is what the draft has, every column (the rows it did not write were equal already: that is
  -- why it did not write them), and public's digests after it are the ones before moved by those rows.
  dg_after := dg_public;
  for t in select * from pg_temp.release_t order by ord loop
    continue when (counts -> t.tbl ->> 'insert')::bigint + (counts -> t.tbl ->> 'update')::bigint
                  + (counts -> t.tbl ->> 'delete')::bigint = 0;
    if (counts -> t.tbl ->> 'insert')::bigint + (counts -> t.tbl ->> 'update')::bigint > 0 then
      execute format(
        'select string_agg(c.key::text, '', '' order by c.key::text)
           from public.release_changes c
          cross join lateral jsonb_populate_record(null::public.%1$I, c.key) k
           left join public.%1$I p on %2$s
           left join draft.%1$I d on %3$s
          where c.release_id = $1 and c.table_name = %1$L and c.op in (''insert'', ''update'')
            and (p.%4$I is null or d.%4$I is null or row(%5$s) is distinct from row(%6$s))',
        t.tbl,
        (select string_agg(format('p.%1$I = k.%1$I', k), ' and ') from unnest(t.pk) k),
        (select string_agg(format('d.%1$I = k.%1$I', k), ' and ') from unnest(t.pk) k),
        t.pk[1],
        (select string_agg(format('p.%I', c), ', ' order by i) from unnest(t.cols) with ordinality as u (c, i)),
        (select string_agg(format('d.%I', c), ', ' order by i) from unnest(t.cols) with ordinality as u (c, i)))
        into found using rid;
      if found is not null then
        -- (it never should: a trigger of public that changes what it is given would do it)
        raise exception 'publish_release: after publishing, the draft is not what is published: % %',
          t.tbl, left(found, 500);
      end if;
    end if;
    -- (Revisión de cero, 1.7, parte 5: the keys it deleted are read too: a row that came back after its delete is
    -- in public, and the digest after has to have it)
    dg_after := public.release_digest_shift(dg_after, t.tbl,
                  public.release_rows_digest(rid, t.tbl, array['insert', 'update', 'delete'], 'current'),
                  public.release_rows_digest(rid, t.tbl, array['update', 'delete'], 'before'));
  end loop;
  -- Revisión de cero (1.7, parte 5): the rows checked above are the ones publishing wrote; a row it could not write
  -- in or take out (a trigger that skips it) is not among them, and public would be left different from the draft
  -- without anybody seeing it (before part 5, draft_pending_changes() over the whole tables saw it). The draft does
  -- not change while publishing but in the columns publishing decides, so public's digests after it have to be the
  -- draft's; where a digest reads a decided column (quiz_questions.version and answer_version), its number of rows.
  select string_agg(x.tbl, ', ' order by x.ord) into found
    from pg_temp.release_t x
   where case when public.release_digest_columns(x.tbl) && x.decided
              then dg_after -> x.tbl -> 0 is distinct from dg_draft -> x.tbl -> 0
              else dg_after -> x.tbl is distinct from dg_draft -> x.tbl end;
  if found is not null then
    raise exception 'publish_release: after publishing, the draft is not what is published: %', found;
  end if;

  -- The marks were for the draft that was just published.
  delete from public.release_marks where true;
  update public.releases r
     set changes = counts, public_digests = dg_after,
         public_fingerprint = public.release_digests_fingerprint(dg_after)
   where r.id = rid
  returning jsonb_build_object('id', r.id, 'title', r.title, 'publishedAt', r.published_at, 'changes', r.changes)
    into result;
  return result;
end;
$function$;

insert into public.draft_exclusions (kind, name, reason) values
  ('function', 'release_plate_changes', 'Review of a publication: compares the draft''s plates with public''s.');

revoke all on public.plate_books, public.plates, public.plate_terms, public.plate_vocabulary, public.plate_words,
    public.plate_spellings
  from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on public.plate_books, public.plates, public.plate_terms, public.plate_vocabulary, public.plate_words,
    public.plate_spellings
      from anon, authenticated;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    -- Only through its functions.
    revoke all on public.plate_books, public.plates, public.plate_terms, public.plate_vocabulary, public.plate_words,
    public.plate_spellings
      from service_role;
  end if;
end $$;

-- The last publication, marked at the beginning, gets the new shape and its digests with these tables empty.
do $$
declare
  v_id integer := nullif(current_setting('qv.undoable_release', true), '')::integer;
  r public.releases%rowtype;
  now_d jsonb;
  before_d jsonb;
  added text[] := array['plate_books', 'plate_spellings', 'plate_terms', 'plate_vocabulary', 'plate_words', 'plates'];
begin
  if v_id is null then
    return;
  end if;
  select * into r from public.releases x where x.id = v_id;
  now_d := public.release_digests('public');
  if r.id is null or r.status <> 'published' or (now_d - added) is distinct from r.public_digests
     or exists (select from unnest(added) a where now_d -> a is distinct from '[0, 0]'::jsonb) then
    return;
  end if;
  before_d := r.before_digests || (select jsonb_object_agg(a, now_d -> a) from unnest(added) a);
  update public.releases x
     set shape = public.release_shape(),
         public_digests = now_d,
         before_digests = before_d,
         public_fingerprint = public.release_digests_fingerprint(now_d),
         before_fingerprint = public.release_digests_fingerprint(before_d)
   where x.id = r.id;
  perform set_config('qv.undoable_release', '', true);
end $$;

select public.rebuild_draft();
