-- ============================================================
-- A-rent · Схема базы данных (Supabase / PostgreSQL)
-- Выполнить в Supabase: SQL Editor → New query → вставить → Run
-- ============================================================

-- ---------- Пользователи ----------
-- Аккаунты живут в auth.users (создаёт Supabase при входе по SMS).
-- profiles — публичный профиль, создаётся триггером при регистрации.
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text unique,
  full_name text,
  created_at timestamptz not null default now()
);

-- ---------- Организации и участники ----------
-- Организация = компания-арендатор ИЛИ арендодатель.
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('landlord','tenant')),
  contact_phone text,
  created_at timestamptz not null default now()
);

create table memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','manager','accountant')),
  unique (org_id, user_id)
);

-- ---------- Объекты и помещения ----------
create table properties (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade, -- арендодатель
  name text not null,
  address text,
  floors_count int,
  floor_area numeric,            -- площадь этажа (для базы «всё здание», мойка)
  wash_base_area numeric,        -- база распределения «по зданию» (напр. 1500)
  created_at timestamptz not null default now()
);

create table units (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  building text,                 -- ТЗ / СЗ / АН (для Склада РЦ), null для одного здания
  floor text,
  area numeric not null,
  rate numeric,                  -- ставка ₽/м²
  base_rent numeric,             -- аренда ₽/мес по прайсу
  unit_type text,                -- Офис / Склад / Ресторан / ...
  phase text not null default 'vacant'
    check (phase in ('vacant','published','negotiation','leased','vacating')),
  sort int
);

-- ---------- Договоры ----------
create table leases (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references units(id) on delete cascade,
  tenant_org_id uuid not null references organizations(id) on delete cascade,
  monthly_rent numeric not null default 0,
  is_subsidized boolean not null default false,  -- «Льготно» (Школа Иняз)
  deposit numeric default 0,
  start_date date,
  end_date date,
  status text not null default 'active' check (status in ('active','ending','archived')),
  created_at timestamptz not null default now()
);

-- ---------- Начисления ----------
create table charges (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  lease_id uuid references leases(id) on delete set null,
  period date not null,          -- первое число месяца
  kind text not null default 'rent' check (kind in ('rent','utility','service','other')),
  title text,                    -- «Аренда», «Отопление», «Мойка здания»...
  plan_amount numeric not null default 0,
  fact_amount numeric,           -- null = не оплачено/не внесено
  comment text,
  created_at timestamptz not null default now()
);

-- ---------- Платежи (фиксация арендодателем; приложение деньги не проводит) ----------
create table payments (
  id uuid primary key default gen_random_uuid(),
  lease_id uuid not null references leases(id) on delete cascade,
  amount numeric not null,
  paid_at date not null default current_date,
  method text default 'transfer' check (method in ('cash','transfer','other')),
  status text not null default 'confirmed'
    check (status in ('reported','confirmed','rejected')), -- reported = «арендатор сообщил»
  note text,
  created_at timestamptz not null default now()
);

-- ---------- Расходы арендодателя ----------
create table expenses (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  period date not null,
  title text not null,
  plan_amount numeric default 0,
  fact_amount numeric,
  comment text
);

-- ---------- Заявки ----------
create table tickets (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  lease_id uuid references leases(id) on delete set null,
  category text,
  body text not null,
  status text not null default 'new'
    check (status in ('new','accepted','in_progress','done','rejected')),
  rating int check (rating between 1 and 5),
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- ---------- Приглашения ----------
create table invites (
  id uuid primary key default gen_random_uuid(),
  lease_id uuid not null references leases(id) on delete cascade,
  phone text,
  code text unique not null,
  status text not null default 'pending' check (status in ('pending','accepted','revoked')),
  created_at timestamptz not null default now()
);

-- ---------- Публичный контур (этап 4, таблицы закладываем сразу) ----------
create table listings (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references units(id) on delete cascade,
  price_hint numeric,
  description text,
  status text not null default 'active' check (status in ('active','paused','closed')),
  published_at timestamptz not null default now()
);

create table watchers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('unit_queue','property_watch','filter')),
  unit_id uuid references units(id) on delete cascade,
  property_id uuid references properties(id) on delete cascade,
  filter_json jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================
-- RLS: «арендатор видит только своё, арендодатель — только свои объекты»
-- ============================================================
alter table profiles enable row level security;
alter table organizations enable row level security;
alter table memberships enable row level security;
alter table properties enable row level security;
alter table units enable row level security;
alter table leases enable row level security;
alter table charges enable row level security;
alter table payments enable row level security;
alter table expenses enable row level security;
alter table tickets enable row level security;
alter table invites enable row level security;
alter table listings enable row level security;
alter table watchers enable row level security;

-- Мои организации
create or replace function my_org_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select org_id from memberships where user_id = auth.uid()
$$;

-- Объекты моих организаций-арендодателей
create or replace function my_property_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from properties p where p.org_id in (select my_org_ids())
$$;

-- Договоры моих организаций-арендаторов
create or replace function my_lease_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select l.id from leases l where l.tenant_org_id in (select my_org_ids())
$$;

create policy "profile self" on profiles for all using (id = auth.uid());
create policy "orgs mine" on organizations for select using (id in (select my_org_ids()));
create policy "memberships mine" on memberships for select using (user_id = auth.uid());

create policy "props owner all" on properties for all using (org_id in (select my_org_ids()));
-- арендатор видит объект, в котором арендует
create policy "props tenant read" on properties for select using (
  id in (select u.property_id from units u join leases l on l.unit_id = u.id
         where l.id in (select my_lease_ids()))
);

create policy "units owner all" on units for all using (property_id in (select my_property_ids()));
create policy "units public read" on units for select using (phase in ('published'));

create policy "leases owner all" on leases for all using (
  unit_id in (select u.id from units u where u.property_id in (select my_property_ids()))
);
create policy "leases tenant read" on leases for select using (id in (select my_lease_ids()));

create policy "charges owner all" on charges for all using (property_id in (select my_property_ids()));
create policy "charges tenant read" on charges for select using (lease_id in (select my_lease_ids()));

create policy "payments owner all" on payments for all using (
  lease_id in (select l.id from leases l join units u on u.id = l.unit_id
               where u.property_id in (select my_property_ids()))
);
create policy "payments tenant rw" on payments for select using (lease_id in (select my_lease_ids()));
create policy "payments tenant report" on payments for insert
  with check (lease_id in (select my_lease_ids()) and status = 'reported');

create policy "expenses owner all" on expenses for all using (property_id in (select my_property_ids()));

create policy "tickets owner all" on tickets for all using (property_id in (select my_property_ids()));
create policy "tickets tenant rw" on tickets for select using (lease_id in (select my_lease_ids()));
create policy "tickets tenant create" on tickets for insert with check (lease_id in (select my_lease_ids()));

create policy "invites owner all" on invites for all using (
  lease_id in (select l.id from leases l join units u on u.id = l.unit_id
               where u.property_id in (select my_property_ids()))
);

create policy "listings public read" on listings for select using (status = 'active');
create policy "listings owner all" on listings for all using (
  unit_id in (select u.id from units u where u.property_id in (select my_property_ids()))
);
create policy "watchers self" on watchers for all using (user_id = auth.uid());

-- Автосоздание профиля при регистрации
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, phone) values (new.id, new.phone)
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();
