-- The site's own sign-in with Google, in place of Supabase Auth: the same accounts, with their ids, and the same table of
-- sessions, which the functions of the site already read. Only the API's server role comes in here.
create schema login;

-- How long a session lasts without being used.
create function login.lasts() returns interval language sql immutable set search_path to '' as $$
  select interval '90 days'
$$;

create function login.user_of(p_user uuid, p_session uuid) returns jsonb
language sql stable set search_path to '' as $$
  select jsonb_build_object('id', u.id, 'email', lower(trim(u.email)), 'meta', u.raw_user_meta_data,
                            'created_at', u.created_at,
                            'last_seen_at', greatest(u.last_sign_in_at, s.updated_at), 'session_id', s.id)
    from auth.users u join auth.sessions s on s.user_id = u.id
   where u.id = p_user and s.id = p_session
$$;

-- The account of who Google says, made if it is new and may enter; and a session for it. `p`: sub, email, name, picture,
-- user_agent, ip. `refused` is `account` for one of the domain that is not invited and `domain` for the rest.
create function login.enter(p jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  v_email text := lower(trim(p ->> 'email'));
  v_google text := p ->> 'sub';
  v_about jsonb := jsonb_strip_nulls(jsonb_build_object(
    'sub', v_google, 'provider_id', v_google, 'email', v_email, 'email_verified', true, 'name', p ->> 'name',
    'full_name', p ->> 'name', 'picture', p ->> 'picture', 'avatar_url', p ->> 'picture'));
  v_user uuid;
  v_session uuid;
begin
  -- Two tabs entering for the first time at once make one account.
  perform pg_advisory_xact_lock(hashtextextended('login:' || v_email, 0));
  select i.user_id into v_user from auth.identities i where i.provider = 'google' and i.provider_id = v_google;
  if v_user is null then
    select u.id into v_user from auth.users u where lower(trim(u.email)) = v_email order by u.created_at limit 1;
  end if;

  if v_user is null then
    if public.hook_before_user_created(jsonb_build_object('user', jsonb_build_object('email', v_email))) ? 'error' then
      return jsonb_build_object('refused', case when public.is_allowed_email(v_email) then 'account' else 'domain' end);
    end if;
    insert into auth.users (email, raw_user_meta_data, last_sign_in_at) values (v_email, v_about, now())
      returning id into v_user;
  else
    update auth.users u set raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}') || v_about, last_sign_in_at = now()
     where u.id = v_user;
  end if;

  update auth.identities i set identity_data = v_about, email = v_email, last_sign_in_at = now(), updated_at = now()
   where i.provider = 'google' and i.provider_id = v_google;
  if not found then
    insert into auth.identities (provider_id, user_id, identity_data, provider, email, last_sign_in_at, updated_at)
      values (v_google, v_user, v_about, 'google', v_email, now(), now());
  end if;

  delete from auth.sessions s where s.user_id = v_user and s.not_after < now();
  insert into auth.sessions (user_id, updated_at, not_after, user_agent, ip)
    values (v_user, now(), now() + login.lasts(), left(p ->> 'user_agent', 500), nullif(p ->> 'ip', '')::inet)
    returning id into v_session;
  return jsonb_build_object('user', login.user_of(v_user, v_session));
end;
$$;

-- The session if it is still open, or null. With `p_renew`, using it moves its end, once a day at most (`renewed`).
create function login.session(p_session uuid, p_user uuid, p_renew boolean) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  v_renewed boolean := false;
begin
  if p_renew then
    update auth.sessions s set updated_at = now(), not_after = now() + login.lasts()
     where s.id = p_session and s.user_id = p_user and s.not_after > now()
       and coalesce(s.updated_at, s.created_at) < now() - interval '1 day';
    v_renewed := found;
  end if;
  return (select login.user_of(s.user_id, s.id) || jsonb_build_object('renewed', v_renewed)
            from auth.sessions s
           where s.id = p_session and s.user_id = p_user and (s.not_after is null or s.not_after > now()));
end;
$$;

-- Leaving closes the sessions of every device, as Supabase Auth did; one that is already closed closes none.
create function login.leave(p_session uuid, p_user uuid) returns void
language sql security definer set search_path to '' as $$
  delete from auth.sessions s
   where s.user_id = p_user
     and exists (select 1 from auth.sessions mine
                  where mine.id = p_session and mine.user_id = p_user and mine.not_after > now())
$$;

grant usage on schema login to service_role;
revoke all on all functions in schema login from public;
grant execute on function login.enter(jsonb), login.session(uuid, uuid, boolean), login.leave(uuid, uuid) to service_role;
