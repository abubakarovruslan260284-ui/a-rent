-- 0002: устраняет предупреждения Supabase Security Advisor
-- "Public Can Execute SECURITY DEFINER Function" для служебных функций.
-- Правило миграций: только добавляющие изменения (REVOKE/GRANT) — сами
-- функции и их логика не меняются, старые данные не затрагиваются.

-- handle_new_user() вызывается только триггером при регистрации нового
-- пользователя. Прямой вызов через API ей не нужен ни одной роли —
-- срабатывание триггера НЕ требует права EXECUTE у вставляющей роли,
-- так что закрытие доступа ничего не сломает.
revoke execute on function public.handle_new_user() from public;

-- my_org_ids / my_lease_ids / my_property_ids используются ВНУТРИ политик
-- RLS и обязаны остаться выполнимыми для авторизованных пользователей —
-- иначе сломается весь доступ к данным. Но анонимный доступ и прямой
-- вызов через /rpc можно и нужно закрыть.
revoke execute on function public.my_org_ids() from public;
revoke execute on function public.my_lease_ids() from public;
revoke execute on function public.my_property_ids() from public;

grant execute on function public.my_org_ids() to authenticated;
grant execute on function public.my_lease_ids() to authenticated;
grant execute on function public.my_property_ids() to authenticated;
