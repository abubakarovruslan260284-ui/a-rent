-- 0007: недостающие RLS-политики на создание строк.
-- Симптом: "new row violates row-level security policy for table organizations"
-- при онбординге и заселении арендатора. Выполнить после 0006.

-- Кто создал организацию (нужно, чтобы создатель сразу видел свою запись)
alter table organizations add column if not exists created_by uuid default auth.uid();

-- Создавать организации может любой залогиненный
-- (свою организацию-арендодателя в онбординге, карточку арендатора при заселении)
create policy "orgs insert" on organizations
  for insert to authenticated with check (true);

-- Создатель видит созданные им организации (включая карточки арендаторов)
create policy "orgs select by creator" on organizations
  for select using (created_by = auth.uid());

-- Арендодатель видит организации-арендаторы своих объектов (для сотрудников в будущем)
create policy "orgs select tenants of my properties" on organizations
  for select using (
    id in (select l.tenant_org_id from leases l
           join units u on u.id = l.unit_id
           where u.property_id in (select my_property_ids()))
  );

-- Обновлять организацию может её участник или создатель
create policy "orgs update" on organizations
  for update using (created_by = auth.uid() or id in (select my_org_ids()));

-- Членство: пользователь может добавить сам себя (онбординг)
create policy "memberships self insert" on memberships
  for insert to authenticated with check (user_id = auth.uid());
