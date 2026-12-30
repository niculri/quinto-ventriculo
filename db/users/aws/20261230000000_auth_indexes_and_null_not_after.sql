-- Add missing secondary indexes and identity uniqueness on auth.* in AWS, and allow sessions with null not_after to renew or sign out.

create unique index if not exists auth_identities_provider_id_uniq
  on auth.identities (provider, provider_id);

create index if not exists auth_identities_user_id_idx
  on auth.identities (user_id);

create index if not exists auth_sessions_user_id_idx
  on auth.sessions (user_id);

create index if not exists auth_users_email_lower_idx
  on auth.users (lower(trim(email)));

create index if not exists auth_refresh_tokens_user_id_idx
  on auth.refresh_tokens (user_id);

create or replace function login.session(p_session uuid, p_user uuid, p_renew boolean) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  v_renewed boolean := false;
begin
  if p_renew then
    update auth.sessions s set updated_at = now(), not_after = now() + login.lasts()
     where s.id = p_session and s.user_id = p_user and (s.not_after is null or s.not_after > now())
       and coalesce(s.updated_at, s.created_at) < now() - interval '1 day';
    v_renewed := found;
  end if;
  return (select login.user_of(s.user_id, s.id) || jsonb_build_object('renewed', v_renewed)
            from auth.sessions s
           where s.id = p_session and s.user_id = p_user and (s.not_after is null or s.not_after > now()));
end;
$$;

create or replace function login.leave(p_session uuid, p_user uuid) returns void
language sql security definer set search_path to '' as $$
  delete from auth.sessions s
   where s.user_id = p_user
     and exists (select 1 from auth.sessions mine
                  where mine.id = p_session and mine.user_id = p_user
                    and (mine.not_after is null or mine.not_after > now()))
$$;
