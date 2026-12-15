-- A-rent · внутренняя версия для здания Бахамберг.
-- Вход по номеру и паролю (без SMS), всё состояние приложения — одним документом.
-- Таблицы закрыты RLS без политик: доступ только через функции ниже.
-- Пользователи добавляются отдельным запросом (пароли в репозиторий не кладём).

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.bh_users (
  phone text primary key,                 -- 10 цифр без +7
  pass_hash text not null,
  name text,
  fails int not null default 0,
  locked_until timestamptz
);
create table if not exists public.bh_sessions (
  token uuid primary key default gen_random_uuid(),
  phone text not null references public.bh_users(phone) on delete cascade,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create table if not exists public.bh_state (
  id text primary key,
  data jsonb not null,
  rev int not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text
);
create table if not exists public.bh_log (   -- история сохранений: можно откатиться
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  phone text,
  rev int,
  data jsonb
);
alter table public.bh_users    enable row level security;
alter table public.bh_sessions enable row level security;
alter table public.bh_state    enable row level security;
alter table public.bh_log      enable row level security;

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
    return jsonb_build_object('ok', true, 'token', t, 'name', u.name);
  end if;
  -- пять ошибок подряд — пауза 15 минут
  update public.bh_users
     set fails = case when fails + 1 >= 5 then 0 else fails + 1 end,
         locked_until = case when fails + 1 >= 5 then now() + interval '15 minutes' else locked_until end
   where phone = p_phone;
  return jsonb_build_object('ok', false, 'err', 'bad');
end $$;

create or replace function public.bh_phone(p_token uuid)
returns text language sql security definer set search_path = public as $$
  update public.bh_sessions set seen_at = now()
   where token = p_token and created_at > now() - interval '180 days'
  returning phone
$$;

create or replace function public.bh_load(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ph text; s public.bh_state;
begin
  ph := public.bh_phone(p_token);
  if ph is null then return jsonb_build_object('ok', false, 'err', 'auth'); end if;
  select * into s from public.bh_state where id = 'main';
  if not found then return jsonb_build_object('ok', true, 'rev', 0, 'data', null); end if;
  return jsonb_build_object('ok', true, 'rev', s.rev, 'data', s.data, 'at', s.updated_at, 'by', s.updated_by);
end $$;

create or replace function public.bh_save(p_token uuid, p_rev int, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ph text; cur int;
begin
  ph := public.bh_phone(p_token);
  if ph is null then return jsonb_build_object('ok', false, 'err', 'auth'); end if;
  select rev into cur from public.bh_state where id = 'main' for update;
  if not found then
    if p_rev <> 0 then return jsonb_build_object('ok', false, 'err', 'conflict', 'rev', 0); end if;
    insert into public.bh_state(id, data, rev, updated_by) values ('main', p_data, 1, ph);
    insert into public.bh_log(phone, rev, data) values (ph, 1, p_data);
    return jsonb_build_object('ok', true, 'rev', 1);
  end if;
  if cur <> p_rev then return jsonb_build_object('ok', false, 'err', 'conflict', 'rev', cur); end if;
  update public.bh_state set data = p_data, rev = cur + 1, updated_at = now(), updated_by = ph where id = 'main';
  insert into public.bh_log(phone, rev, data) values (ph, cur + 1, p_data);
  delete from public.bh_log where id < (select max(id) from public.bh_log) - 300;
  return jsonb_build_object('ok', true, 'rev', cur + 1);
end $$;

create or replace function public.bh_logout(p_token uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.bh_sessions where token = p_token
$$;

revoke execute on function public.bh_phone(uuid) from public, anon, authenticated;
revoke execute on function public.bh_login(text, text), public.bh_load(uuid), public.bh_save(uuid, int, jsonb), public.bh_logout(uuid) from public;
grant  execute on function public.bh_login(text, text), public.bh_load(uuid), public.bh_save(uuid, int, jsonb), public.bh_logout(uuid) to anon, authenticated;
