-- set_release_mark() gets the 55 s of the other publishing functions (20261113000000_publish_speed.sql).
--
-- It checks the draft against the fingerprint the panel showed, and the fingerprint reads every table of public and of
-- the draft: about 4 s with the content of two semesters, and more when two marks arrive at once or the database is
-- cold. With PostgREST's 8 s, a mark ticked in the panel could come back as a 500 (statement timeout, 57014) while
-- publishing, which needs the marks, then refused the publication. Only this setting changes.

alter function public.set_release_mark(text, text, boolean, text) set statement_timeout = '55s';
notify pgrst, 'reload schema';

select public.rebuild_draft();
