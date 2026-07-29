-- 0003: исправление 0002 — в Supabase по умолчанию для новых функций в схеме
-- public права EXECUTE выдаются не только роли PUBLIC, но и явно ролям
-- anon и authenticated (через ALTER DEFAULT PRIVILEGES). Поэтому
-- "revoke ... from public" из 0002 их не затронул. Отзываем явно по именам.

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.my_org_ids() from public, anon, authenticated;
revoke execute on function public.my_lease_ids() from public, anon, authenticated;
revoke execute on function public.my_property_ids() from public, anon, authenticated;

-- Возвращаем доступ туда, где он реально нужен: RLS-политики выполняются
-- от имени залогиненного пользователя (authenticated) — без этого сломается
-- весь доступ к данным.
grant execute on function public.my_org_ids() to authenticated;
grant execute on function public.my_lease_ids() to authenticated;
grant execute on function public.my_property_ids() to authenticated;
