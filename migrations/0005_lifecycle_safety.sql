-- 0005: защита жизненного цикла данных.
-- 1) Финансовую историю невозможно снести каскадом (cascade → restrict)
-- 2) Дубли начислений аренды невозможны физически (частично-уникальный индекс)
-- 3) Услуги архивируются, а не удаляются
-- Выполнить в Supabase SQL Editor после 0004.

-- --- 1. Каскады → запрет для финансовых связей ---
alter table charges  drop constraint charges_property_id_fkey;
alter table charges  add  constraint charges_property_id_fkey
  foreign key (property_id) references properties(id) on delete restrict;

alter table payments drop constraint payments_lease_id_fkey;
alter table payments add  constraint payments_lease_id_fkey
  foreign key (lease_id) references leases(id) on delete restrict;

alter table expenses drop constraint expenses_property_id_fkey;
alter table expenses add  constraint expenses_property_id_fkey
  foreign key (property_id) references properties(id) on delete restrict;

alter table leases   drop constraint leases_unit_id_fkey;
alter table leases   add  constraint leases_unit_id_fkey
  foreign key (unit_id) references units(id) on delete restrict;

alter table leases   drop constraint leases_tenant_org_id_fkey;
alter table leases   add  constraint leases_tenant_org_id_fkey
  foreign key (tenant_org_id) references organizations(id) on delete restrict;

alter table units    drop constraint units_property_id_fkey;
alter table units    add  constraint units_property_id_fkey
  foreign key (property_id) references properties(id) on delete restrict;

-- --- 2. Один договор — одно начисление аренды за месяц ---
create unique index if not exists uniq_rent_charge_per_month
  on charges (lease_id, period) where kind = 'rent';

-- --- 3. Архив услуг вместо удаления ---
alter table services add column if not exists archived boolean not null default false;

-- --- 4. Архивные поля справочников (мягкое удаление на будущее) ---
alter table properties    add column if not exists archived_at timestamptz;
alter table units         add column if not exists archived_at timestamptz;
alter table organizations add column if not exists archived_at timestamptz;
