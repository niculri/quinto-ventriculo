-- What was brought from Cloudflare is told apart from what the site writes here, so that bringing it again takes away
-- only what was brought.
alter table panel.usage_events add column brought boolean not null default false;
alter table panel.client_errors add column brought boolean not null default false;

create function panel.bring_events(p jsonb, since timestamptz, until timestamptz, clear boolean) returns jsonb
language plpgsql set search_path = '' as $$
declare
  last_usage bigint;
  last_error bigint;
begin
  if clear then
    delete from panel.usage_events where brought and at >= since and at < until;
    delete from panel.client_errors where brought and at >= since and at < until;
  end if;
  lock table panel.usage_events, panel.client_errors in share row exclusive mode;
  select coalesce(max(id), 0) into last_usage from panel.usage_events;
  select coalesce(max(id), 0) into last_error from panel.client_errors;
  perform panel.record_events(p);
  update panel.usage_events set brought = true where id > last_usage;
  update panel.client_errors set brought = true where id > last_error;
  return jsonb_build_object(
    'usage', (select count(*) from panel.usage_events where brought and at >= since and at < until),
    'errors', (select count(*) from panel.client_errors where brought and at >= since and at < until));
end $$;
revoke all on function panel.bring_events(jsonb, timestamptz, timestamptz, boolean) from public, service_role;
