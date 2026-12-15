-- The check of assessment_settings.priorities, written again with its three conditions in one AND: written with
-- `between` it was kept as an AND inside another, and a dump restored joins them into one, so the restore test of
-- the backups saw it as different. The same rule; the table is small, so validating it again is instant.
alter table public.assessment_settings
  drop constraint assessment_settings_priorities_check,
  add constraint assessment_settings_priorities_check
    check (cardinality(priorities) >= 1 and cardinality(priorities) <= 3
           and priorities <@ '{1,2,3}'::smallint[]);
