-- A-rent · Бахамберг: управляющий и управление пользователями из приложения.
-- Управляющий (role = 'admin') добавляет, меняет и удаляет пользователей: номер — 10 цифр, пароль — 5 цифр.

alter table public.bh_users add column if not exists role text not null default 'user';
-- При первичной настройке передайте номер через локальный параметр
-- app.bh_bootstrap_phone в защищённой сессии администратора базы данных.
-- Реальные номера и учётные данные не входят в репозиторий.
update public.bh_users set role = 'admin'
 where phone = nullif(current_setting('app.bh_bootstrap_phone', true), '')
   and not exists (select 1 from public.bh_users where role = 'admin');

create or replace function public.bh_login(p_phone text, p_pass text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare u public.bh_users; t uuid;
begin
  select * into u from public.bh_users where phone = p_phone;
  if not found then
    perform pg_sleep(0.3);
    return jsonb_build_object('ok', false, 'err', 'bad');
  end if;
  if u.locked_until is not null and u.locked_until > now() then
    return jsonb_build_object('ok', false, 'err', 'locked');
  end if;
  if u.pass_hash = crypt(p_pass, u.pass_hash) then
    update public.bh_users set fails = 0, locked_until = null where phone = p_phone;
    insert into public.bh_sessions(phone) values (p_phone) returning token into t;
    return jsonb_build_object('ok', true, 'token', t, 'name', u.name, 'role', u.role);
  end if;
  update public.bh_users
     set fails = case when fails + 1 >= 5 then 0 else fails + 1 end,
         locked_until = case when fails + 1 >= 5 then now() + interval '15 minutes' else locked_until end
   where phone = p_phone;
  return jsonb_build_object('ok', false, 'err', 'bad');
end $$;

create or replace function public.bh_load(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ph text; s public.bh_state; r text;
begin
  ph := public.bh_phone(p_token);
  if ph is null then return jsonb_build_object('ok', false, 'err', 'auth'); end if;
  select role into r from public.bh_users where phone = ph;
  select * into s from public.bh_state where id = 'main';
  if not found then return jsonb_build_object('ok', true, 'rev', 0, 'data', null, 'role', r, 'phone', ph); end if;
  return jsonb_build_object('ok', true, 'rev', s.rev, 'data', s.data, 'at', s.updated_at, 'by', s.updated_by, 'role', r, 'phone', ph);
end $$;

-- номер управляющего по токену; для остальных — null
create or replace function public.bh_admin(p_token uuid)
returns text language sql security definer set search_path = public as $$
  select u.phone from public.bh_sessions s join public.bh_users u on u.phone = s.phone
   where s.token = p_token and s.created_at > now() - interval '180 days' and u.role = 'admin'
$$;

create or replace function public.bh_users_list(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.bh_admin(p_token) is null then return jsonb_build_object('ok', false, 'err', 'forbidden'); end if;
  return jsonb_build_object('ok', true, 'users', (
    select coalesce(jsonb_agg(jsonb_build_object('phone', phone, 'name', name, 'role', role) order by role, phone), '[]'::jsonb)
      from public.bh_users));
end $$;

create or replace function public.bh_user_save(p_token uuid, p_old text, p_phone text, p_pass text, p_name text, p_role text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me text; r text; has_pass boolean;
begin
  me := public.bh_admin(p_token);
  if me is null then return jsonb_build_object('ok', false, 'err', 'forbidden'); end if;
  if p_phone is null or p_phone !~ '^[0-9]{10}$' then return jsonb_build_object('ok', false, 'err', 'phone'); end if;
  has_pass := p_pass is not null and p_pass <> '';
  if has_pass and p_pass !~ '^[0-9]{5}$' then return jsonb_build_object('ok', false, 'err', 'pass'); end if;
  r := case when p_role = 'admin' then 'admin' else 'user' end;

  if p_old is null or p_old = '' then                       -- новый пользователь
    if not has_pass then return jsonb_build_object('ok', false, 'err', 'pass'); end if;
    if exists (select 1 from public.bh_users where phone = p_phone) then return jsonb_build_object('ok', false, 'err', 'exists'); end if;
    insert into public.bh_users(phone, pass_hash, name, role) values (p_phone, crypt(p_pass, gen_salt('bf')), nullif(p_name, ''), r);
    return jsonb_build_object('ok', true, 'phone', p_phone);
  end if;

  if not exists (select 1 from public.bh_users where phone = p_old) then return jsonb_build_object('ok', false, 'err', 'notfound'); end if;
  if p_old = me then r := 'admin'; end if;                  -- себя разжаловать нельзя
  if p_phone <> p_old then                                  -- смена номера: новая строка, сессии переезжают
    if exists (select 1 from public.bh_users where phone = p_phone) then return jsonb_build_object('ok', false, 'err', 'exists'); end if;
    insert into public.bh_users(phone, pass_hash, name, role)
      select p_phone, pass_hash, name, role from public.bh_users where phone = p_old;
    update public.bh_sessions set phone = p_phone where phone = p_old;
    delete from public.bh_users where phone = p_old;
  end if;
  update public.bh_users
     set name = nullif(p_name, ''), role = r, fails = 0, locked_until = null,
         pass_hash = case when has_pass then crypt(p_pass, gen_salt('bf')) else pass_hash end
   where phone = p_phone;
  if has_pass then delete from public.bh_sessions where phone = p_phone and token <> p_token; end if;
  return jsonb_build_object('ok', true, 'phone', p_phone);
end $$;

create or replace function public.bh_user_del(p_token uuid, p_phone text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me text;
begin
  me := public.bh_admin(p_token);
  if me is null then return jsonb_build_object('ok', false, 'err', 'forbidden'); end if;
  if p_phone = me then return jsonb_build_object('ok', false, 'err', 'self'); end if;
  delete from public.bh_users where phone = p_phone;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.bh_admin(uuid) from public, anon, authenticated;
revoke execute on function public.bh_users_list(uuid), public.bh_user_save(uuid, text, text, text, text, text), public.bh_user_del(uuid, text) from public;
grant  execute on function public.bh_users_list(uuid), public.bh_user_save(uuid, text, text, text, text, text), public.bh_user_del(uuid, text) to anon, authenticated;
grant  execute on function public.bh_login(text, text), public.bh_load(uuid) to anon, authenticated;
