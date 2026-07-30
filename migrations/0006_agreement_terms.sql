-- 0006: условия соглашения, матрица услуг по договору, общие расходы организации,
-- остаток коммуналки по пустующим — в расходы. Выполнить после 0005.

-- --- Условия соглашения (карточка договора) ---
alter table leases add column if not exists billing_period text not null default 'monthly'
  check (billing_period in ('monthly','quarterly','yearly'));   -- период платежей
alter table leases add column if not exists payment_day int not null default 5
  check (payment_day between 1 and 28);                          -- день оплаты (для напоминаний)
alter table leases add column if not exists payment_scheme text not null default 'postpay'
  check (payment_scheme in ('prepay','postpay','first_last'));   -- предоплата/постоплата/первый+последний

-- --- Матрица «услуга × договор» (кейс автономного отопления) ---
create table lease_service_terms (
  id uuid primary key default gen_random_uuid(),
  lease_id uuid not null references leases(id) on delete cascade,
  service_id uuid not null references services(id) on delete cascade,
  mode text not null default 'separate'
    check (mode in ('included','separate','excluded')),
  -- included = входит в аренду (не выставляется), separate = выставляется отдельно,
  -- excluded = не применяется + площадь исключается из базы распределения
  unique (lease_id, service_id)
);
alter table lease_service_terms enable row level security;
create policy "lst owner all" on lease_service_terms for all using (
  lease_id in (select l.id from leases l join units u on u.id = l.unit_id
               where u.property_id in (select my_property_ids()))
);
create policy "lst tenant read" on lease_service_terms for select
  using (lease_id in (select my_lease_ids()));

-- --- Общие расходы организации (зарплата бухгалтера на все объекты) ---
alter table expenses alter column property_id drop not null;
alter table expenses add column if not exists org_id uuid references organizations(id) on delete restrict;
alter table expenses add constraint expenses_has_target
  check (property_id is not null or org_id is not null);
create policy "expenses org all" on expenses for all
  using (org_id in (select my_org_ids()));

-- --- Остаток коммуналки по пустующим площадям → в расходы собственника ---
alter table services add column if not exists vacant_to_expense boolean not null default true;
