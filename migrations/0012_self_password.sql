-- Бахамберг. Выполнить одним запросом после 0011_security.sql.
-- При установке пароли и сессии не меняются.
begin;
set local lock_timeout = '5s';

-- Если срок действия сессий ещё не введён, не включаем новую форму.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'bh_sessions' and column_name = 'expires_at'
  ) then
    raise exception 'Сначала выполните 0011_security.sql';
  end if;
end $$;

create or replace function public.bh_my_password(p_token uuid, p_current text, p_new text)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, extensions, public, pg_temp as $$
declare
  ph text;
  verified jsonb;
begin
  -- Номер берётся из сессии. Последовательные операции одного пользователя
  -- выполняются под блокировкой его записи.
  select u.phone into ph
    from public.bh_users u join public.bh_sessions s on u.phone = s.phone
   where s.token = p_token and s.expires_at > now()
   for update of u;
  if not found then return jsonb_build_object('ok', false, 'err', 'auth'); end if;
  perform 1 from public.bh_sessions
   where token = p_token and phone = ph and expires_at > now() for update;
  if not found then return jsonb_build_object('ok', false, 'err', 'auth'); end if;

  if p_new is null or char_length(p_new) < 15
     or octet_length(convert_to(p_new, 'UTF8')) > 72
     or p_new ~ '^[[:space:]]|[[:space:]]$' then
    return jsonb_build_object('ok', false, 'err', 'pass');
  end if;

  -- Проверка и счётчик попыток едины со входом. Техническая сессия
  -- удаляется в этой же транзакции и никогда не передаётся клиенту.
  verified := public.bh_login(ph, p_current);
  if (verified->>'ok')::boolean is not true then
    return jsonb_build_object('ok', false, 'err',
      case when verified->>'err' = 'locked' then 'locked' else 'bad' end);
  end if;
  perform public.bh_logout((verified->>'token')::uuid);

  if p_current = p_new then
    return jsonb_build_object('ok', false, 'err', 'same');
  end if;
  update public.bh_users
     set pass_hash = crypt(p_new, gen_salt('bf', 12))
   where phone = ph;
  delete from public.bh_sessions where phone = ph and token <> p_token;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.bh_my_password(uuid, text, text) from public;
grant execute on function public.bh_my_password(uuid, text, text) to anon, authenticated;

-- Состав ответа из 0010 сохранён. Новая кнопка доступна при успешной загрузке.
create or replace function public.bh_load(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ph text; s public.bh_state; r text;
begin
  ph := public.bh_phone(p_token);
  if ph is null then return jsonb_build_object('ok', false, 'err', 'auth'); end if;
  select role into r from public.bh_users where phone = ph;
  select * into s from public.bh_state where id = 'main';
  if not found then return jsonb_build_object('ok', true, 'rev', 0, 'data', null, 'role', r, 'phone', ph, 'can_change_password', true); end if;
  return jsonb_build_object('ok', true, 'rev', s.rev, 'data', s.data, 'at', s.updated_at, 'by', s.updated_by, 'role', r, 'phone', ph, 'can_change_password', true);
end $$;

commit;
