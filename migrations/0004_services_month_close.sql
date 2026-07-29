-- 0004: статьи коммуналки/услуг, закрытие месяца, дата начала вакансии.
-- Только добавляющие изменения. Выполнить в Supabase SQL Editor после 0003.

-- Справочник услуг объекта («статьи»): метод расчёта из конструктора
create table services (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  title text not null,
  method text not null default 'tenants_area'
    check (method in ('tenants_area','building_area','meter','fixed','equal')),
  tariff numeric,          -- ₽/ед для method='meter'
  fixed_amount numeric,    -- ₽ для method='fixed'
  regular boolean not null default false,
  created_at timestamptz not null default now()
);

-- Закрытие месяца (замок): наличие строки = месяц закрыт
create table month_locks (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  period date not null,
  closed_at timestamptz not null default now(),
  unique (property_id, period)
);

-- Дата, с которой помещение пустует (для деньгометра простоя)
alter table units add column if not exists vacant_since date;

-- RLS
alter table services enable row level security;
alter table month_locks enable row level security;
create policy "services owner all" on services for all
  using (property_id in (select my_property_ids()));
create policy "month_locks owner all" on month_locks for all
  using (property_id in (select my_property_ids()));

-- Базовые услуги создадим из приложения при первом открытии «Месяца» (не сеем данные миграцией).
