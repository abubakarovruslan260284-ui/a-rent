-- Бахамберг. Выполнить после 0010_users_admin.sql одним запросом.
-- Установленные пароли, роли и записи учёта не меняются.
begin;
set local lock_timeout = '5s';

-- Фиксированный срок не продлевается при чтении, изменении номера
-- или повторном выполнении миграции. Истёкшие сессии не оживают.
alter table public.bh_sessions add column if not exists expires_at timestamptz;
update public.bh_sessions
   set expires_at = least(created_at + interval '180 days', now() + interval '7 days')
 where expires_at is null;
alter table public.bh_sessions
  alter column expires_at set default (now() + interval '30 days'),
  alter column expires_at set not null;

-- bh_login продолжает создавать сессии тем же способом, указывая только phone.
create or replace function public.bh_phone(p_token uuid)
returns text language sql security definer set search_path = '' as $$
  update public.bh_sessions as s set seen_at = now()
   where s.token = p_token and s.expires_at > now()
  returning s.phone
$$;

create or replace function public.bh_admin(p_token uuid)
returns text language sql security definer set search_path = '' as $$
  select u.phone
    from public.bh_sessions s join public.bh_users u on u.phone = s.phone
   where s.token = p_token and s.expires_at > now() and u.role = 'admin'
$$;

-- Старые клиенты читают поле users, новые также получают правила пароля.
create or replace function public.bh_users_list(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if public.bh_admin(p_token) is null then
    return jsonb_build_object('ok', false, 'err', 'forbidden');
  end if;
  return jsonb_build_object(
    'ok', true, 'password_min', 15, 'password_max_bytes', 72,
    'users', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'phone', phone, 'name', name, 'role', role
             ) order by role, phone), '[]'::jsonb)
        from public.bh_users
    )
  );
end $$;

-- Новые пароли проверяются здесь, в том числе при обращении старого клиента.
-- Пустое поле у существующего пользователя сохраняет текущий хеш.
create or replace function public.bh_user_save(
  p_token uuid, p_old text, p_phone text, p_pass text, p_name text, p_role text
)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, extensions, public, pg_temp as $$
declare
  me text;
  r text;
  has_pass boolean := coalesce(p_pass, '') <> '';
  new_user boolean := coalesce(p_old, '') = '';
  new_hash text;
begin
  me := public.bh_admin(p_token);
  if me is null then return jsonb_build_object('ok', false, 'err', 'forbidden'); end if;
  if p_phone is null or p_phone !~ '^[0-9]{10}$' then
    return jsonb_build_object('ok', false, 'err', 'phone');
  end if;
  if (new_user and not has_pass) or
     (has_pass and (char_length(p_pass) < 15
                    or octet_length(convert_to(p_pass, 'UTF8')) > 72
                    or p_pass ~ '^[[:space:]]|[[:space:]]$')) then
    return jsonb_build_object('ok', false, 'err', 'pass');
  end if;

  if not new_user and not exists (select 1 from public.bh_users where phone = p_old) then
    return jsonb_build_object('ok', false, 'err', 'notfound');
  end if;
  if (new_user or p_phone <> p_old) and exists (select 1 from public.bh_users where phone = p_phone) then
    return jsonb_build_object('ok', false, 'err', 'exists');
  end if;

  r := case when p_old = me or p_role = 'admin' then 'admin' else 'user' end;
  if has_pass then
    new_hash := crypt(p_pass, gen_salt('bf', 12));
  end if;
  if new_user then
    insert into public.bh_users(phone, pass_hash, name, role)
    values (p_phone, new_hash, nullif(p_name, ''), r);
  else
    if p_phone <> p_old then
      insert into public.bh_users(phone, pass_hash, name, role)
        select p_phone, pass_hash, name, role from public.bh_users where phone = p_old;
      update public.bh_sessions set phone = p_phone where phone = p_old;
      delete from public.bh_users where phone = p_old;
    end if;
    update public.bh_users
       set name = nullif(p_name, ''), role = r, fails = 0, locked_until = null,
           pass_hash = coalesce(new_hash, pass_hash)
     where phone = p_phone;
    if has_pass then
      delete from public.bh_sessions where phone = p_phone and token <> p_token;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'phone', p_phone);
end $$;

revoke execute on function public.bh_phone(uuid), public.bh_admin(uuid)
  from public, anon, authenticated;
revoke execute on function public.bh_users_list(uuid), public.bh_user_save(uuid, text, text, text, text, text)
  from public;
grant execute on function public.bh_users_list(uuid), public.bh_user_save(uuid, text, text, text, text, text)
  to anon, authenticated;
commit;
