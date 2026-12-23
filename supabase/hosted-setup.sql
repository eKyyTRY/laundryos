-- ===========================================================================
-- LaundryOS — Setup lengkap Supabase hosted (schema + seed + Storage)
-- ===========================================================================
-- Cara pakai:
--   1. Buka Supabase Dashboard -> SQL Editor -> New query.
--   2. Tempel seluruh isi file ini lalu klik Run (sekali saja pada proyek baru).
--   3. Jangan jalankan dua kali pada proyek yang sama (migrasi tidak idempoten).
--   4. Setelah selesai, buat akun owner lewat Admin API (scripts/create-owner.mjs)
--      atau Dashboard -> Authentication -> Add user, lalu buat profil OWNER.
--
-- Isi file: 9 migration (urut), seed.sql, bucket + policy Storage.
-- ===========================================================================


-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- MIGRATION: 20261223000001_foundation_schema.sql
-- <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

-- LaundryOS — Fase 1 Foundation
-- Skema awal seluruh tabel PRD §7.3 + kolom aditif docs/DATABASE.md §4.
-- Konvensi: UUID PK, TIMESTAMPTZ (UTC), uang BIGINT rupiah bulat, berat NUMERIC(12,2).

create schema if not exists private;
revoke all on schema private from public;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Auth / Employee
-- ---------------------------------------------------------------------------

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now(),
  constraint roles_name_check check (name in ('OWNER', 'ADMIN', 'OPERATOR'))
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text
);

create table public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_id uuid not null references public.permissions (id) on delete cascade,
  constraint role_permissions_role_permission_unique unique (role_id, permission_id)
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null,
  phone text,
  role_id uuid not null references public.roles (id) on delete restrict,
  is_active boolean not null default true,
  employment_status text not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_email_not_blank check (btrim(email) <> ''),
  constraint profiles_full_name_not_blank check (btrim(full_name) <> ''),
  constraint profiles_employment_status_check check (
    employment_status in ('ACTIVE', 'INACTIVE', 'ON_LEAVE')
  )
);

create unique index profiles_email_lower_idx on public.profiles (lower(email));
create index profiles_role_id_idx on public.profiles (role_id);
create index profiles_is_active_idx on public.profiles (is_active);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Customer
-- ---------------------------------------------------------------------------

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  phone_normalized text generated always as (
    regexp_replace(coalesce(phone, ''), '[^0-9+]', '', 'g')
  ) stored,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_name_not_blank check (btrim(name) <> '')
);

create index customers_phone_normalized_idx on public.customers (phone_normalized);
create index customers_name_lower_idx on public.customers (lower(name));

create trigger customers_set_updated_at
before update on public.customers
for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Services
-- ---------------------------------------------------------------------------

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  category text,
  pricing_type text not null,
  current_price bigint not null,
  minimum_quantity numeric(12, 2) not null default 0,
  estimated_duration_hours integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint services_name_not_blank check (btrim(name) <> ''),
  constraint services_pricing_type_check check (
    pricing_type in ('PER_KG', 'PER_ITEM', 'FIXED')
  ),
  constraint services_current_price_non_negative check (current_price >= 0),
  constraint services_minimum_quantity_non_negative check (minimum_quantity >= 0),
  constraint services_duration_non_negative check (estimated_duration_hours >= 0)
);

create index services_is_active_category_idx on public.services (is_active, category);

create trigger services_set_updated_at
before update on public.services
for each row execute function private.set_updated_at();

create table public.service_price_histories (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete restrict,
  old_price bigint not null,
  new_price bigint not null,
  changed_by uuid not null references public.profiles (id) on delete restrict,
  changed_at timestamptz not null default now(),
  reason text,
  constraint service_price_histories_old_price_non_negative check (old_price >= 0),
  constraint service_price_histories_new_price_non_negative check (new_price >= 0)
);

create index service_price_histories_service_changed_idx
  on public.service_price_histories (service_id, changed_at desc);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid not null references public.customers (id) on delete restrict,
  received_by uuid not null references public.profiles (id) on delete restrict,
  order_status text not null default 'RECEIVED',
  payment_status text not null default 'UNPAID',
  order_date timestamptz not null default now(),
  due_date timestamptz,
  estimated_weight numeric(12, 2),
  actual_weight numeric(12, 2),
  subtotal bigint not null default 0,
  discount bigint not null default 0,
  additional_charges bigint not null default 0,
  total_amount bigint not null default 0,
  notes text,
  cancellation_reason text,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_order_status_check check (
    order_status in (
      'RECEIVED', 'SORTING', 'WASHING', 'DRYING', 'IRONING',
      'QUALITY_CONTROL', 'PACKAGING', 'READY_FOR_PICKUP', 'COMPLETED',
      'CANCELLED'
    )
  ),
  constraint orders_payment_status_check check (
    payment_status in ('UNPAID', 'PARTIAL', 'PAID', 'REFUNDED')
  ),
  constraint orders_estimated_weight_non_negative check (
    estimated_weight is null or estimated_weight >= 0
  ),
  constraint orders_actual_weight_non_negative check (
    actual_weight is null or actual_weight >= 0
  ),
  constraint orders_amounts_non_negative check (
    subtotal >= 0 and discount >= 0 and additional_charges >= 0 and total_amount >= 0
  ),
  constraint orders_total_amount_consistent check (
    total_amount = subtotal + additional_charges - discount
  ),
  constraint orders_cancellation_consistent check (
    order_status <> 'CANCELLED'
    or (
      cancellation_reason is not null
      and btrim(cancellation_reason) <> ''
      and cancelled_at is not null
    )
  )
);

create index orders_customer_order_date_idx
  on public.orders (customer_id, order_date desc);
create index orders_status_due_date_idx on public.orders (order_status, due_date);
create index orders_payment_status_idx on public.orders (payment_status);
create index orders_order_date_idx on public.orders (order_date desc);
create index orders_active_due_date_idx on public.orders (due_date)
  where order_status not in ('COMPLETED', 'CANCELLED');

create trigger orders_set_updated_at
before update on public.orders
for each row execute function private.set_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  service_id uuid references public.services (id) on delete set null,
  service_name_snapshot text not null,
  pricing_type_snapshot text not null,
  unit_price_snapshot bigint not null,
  quantity numeric(12, 2) not null,
  unit text not null,
  subtotal bigint not null,
  notes text,
  constraint order_items_pricing_type_check check (
    pricing_type_snapshot in ('PER_KG', 'PER_ITEM', 'FIXED')
  ),
  constraint order_items_unit_price_non_negative check (unit_price_snapshot >= 0),
  constraint order_items_quantity_positive check (quantity > 0),
  constraint order_items_subtotal_non_negative check (subtotal >= 0)
);

create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_service_id_idx on public.order_items (service_id);
-- Maksimal satu item kiloan per pesanan agar berat aktual tidak ditagih berulang.
create unique index order_items_one_per_kg_idx
  on public.order_items (order_id)
  where pricing_type_snapshot = 'PER_KG';

create table public.order_status_histories (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  previous_status text,
  new_status text not null,
  changed_by uuid not null references public.profiles (id) on delete restrict,
  notes text,
  changed_at timestamptz not null default now(),
  constraint order_status_histories_previous_status_check check (
    previous_status is null or previous_status in (
      'RECEIVED', 'SORTING', 'WASHING', 'DRYING', 'IRONING',
      'QUALITY_CONTROL', 'PACKAGING', 'READY_FOR_PICKUP', 'COMPLETED',
      'CANCELLED'
    )
  ),
  constraint order_status_histories_new_status_check check (
    new_status in (
      'RECEIVED', 'SORTING', 'WASHING', 'DRYING', 'IRONING',
      'QUALITY_CONTROL', 'PACKAGING', 'READY_FOR_PICKUP', 'COMPLETED',
      'CANCELLED'
    )
  )
);

create index order_status_histories_order_changed_idx
  on public.order_status_histories (order_id, changed_at desc);

create table public.order_qr_codes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete restrict,
  token_hash text not null unique,
  token_ciphertext text not null,
  generated_at timestamptz not null default now(),
  revoked_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  payment_number text not null unique,
  payment_method text not null,
  amount bigint not null,
  reference_number text,
  verification_status text not null default 'PENDING',
  received_at timestamptz,
  verified_by uuid references public.profiles (id) on delete restrict,
  notes text,
  created_at timestamptz not null default now(),
  constraint payments_method_check check (
    payment_method in ('CASH', 'QRIS', 'BANK_TRANSFER')
  ),
  constraint payments_verification_status_check check (
    verification_status in ('PENDING', 'VERIFIED', 'REJECTED')
  ),
  constraint payments_amount_positive check (amount > 0)
);

create index payments_order_id_idx on public.payments (order_id);
create index payments_received_at_idx on public.payments (received_at);
create index payments_verification_status_idx on public.payments (verification_status);

create table public.payment_reversals (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete restrict,
  amount bigint not null,
  reason text not null,
  processed_by uuid not null references public.profiles (id) on delete restrict,
  processed_at timestamptz not null default now(),
  constraint payment_reversals_amount_positive check (amount > 0),
  constraint payment_reversals_reason_not_blank check (btrim(reason) <> '')
);

create index payment_reversals_payment_id_idx on public.payment_reversals (payment_id);

-- ---------------------------------------------------------------------------
-- Inventory
-- ---------------------------------------------------------------------------

create table public.inventory_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  constraint inventory_categories_name_not_blank check (btrim(name) <> '')
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  address text,
  notes text,
  constraint suppliers_name_not_blank check (btrim(name) <> '')
);

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.inventory_categories (id) on delete set null,
  supplier_id uuid references public.suppliers (id) on delete set null,
  name text not null,
  sku text,
  unit text not null,
  current_stock numeric(12, 2) not null default 0,
  minimum_stock numeric(12, 2) not null default 0,
  average_purchase_price bigint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inventory_items_name_not_blank check (btrim(name) <> ''),
  constraint inventory_items_unit_not_blank check (btrim(unit) <> ''),
  constraint inventory_items_current_stock_non_negative check (current_stock >= 0),
  constraint inventory_items_minimum_stock_non_negative check (minimum_stock >= 0),
  constraint inventory_items_average_price_non_negative check (average_purchase_price >= 0)
);

create unique index inventory_items_sku_idx
  on public.inventory_items (sku)
  where sku is not null;
create index inventory_items_category_id_idx on public.inventory_items (category_id);
create index inventory_items_supplier_id_idx on public.inventory_items (supplier_id);
create index inventory_items_is_active_idx on public.inventory_items (is_active);

create trigger inventory_items_set_updated_at
before update on public.inventory_items
for each row execute function private.set_updated_at();

create table public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  inventory_item_id uuid not null references public.inventory_items (id) on delete restrict,
  transaction_type text not null,
  quantity numeric(12, 2) not null,
  unit_cost bigint,
  reference_type text,
  reference_id uuid,
  notes text,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint inventory_transactions_type_check check (
    transaction_type in ('STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT', 'PURCHASE', 'USAGE', 'WASTE')
  ),
  constraint inventory_transactions_quantity_positive check (quantity > 0),
  constraint inventory_transactions_unit_cost_non_negative check (
    unit_cost is null or unit_cost >= 0
  )
);

create index inventory_transactions_item_created_idx
  on public.inventory_transactions (inventory_item_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Finance
-- ---------------------------------------------------------------------------

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  is_active boolean not null default true,
  constraint expense_categories_name_not_blank check (btrim(name) <> '')
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.expense_categories (id) on delete restrict,
  amount bigint not null,
  description text not null,
  expense_date date not null default current_date,
  payment_method text,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  status text not null default 'ACTIVE',
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id) on delete restrict,
  cancellation_reason text,
  constraint expenses_amount_positive check (amount > 0),
  constraint expenses_description_not_blank check (btrim(description) <> ''),
  constraint expenses_payment_method_check check (
    payment_method is null or payment_method in ('CASH', 'QRIS', 'BANK_TRANSFER')
  ),
  constraint expenses_status_check check (status in ('ACTIVE', 'CANCELLED')),
  constraint expenses_cancellation_consistent check (
    status <> 'CANCELLED'
    or (
      cancelled_at is not null
      and cancelled_by is not null
      and cancellation_reason is not null
      and btrim(cancellation_reason) <> ''
    )
  )
);

create index expenses_date_category_idx on public.expenses (expense_date, category_id);
create index expenses_status_idx on public.expenses (status);

-- ---------------------------------------------------------------------------
-- Quality Control
-- ---------------------------------------------------------------------------

create table public.qc_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  service_id uuid references public.services (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint qc_templates_name_not_blank check (btrim(name) <> '')
);

create table public.qc_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.qc_templates (id) on delete cascade,
  label text not null,
  is_required boolean not null default true,
  sort_order integer not null default 0,
  constraint qc_template_items_label_not_blank check (btrim(label) <> '')
);

create index qc_template_items_template_sort_idx
  on public.qc_template_items (template_id, sort_order);

create table public.quality_checks (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete restrict,
  inspector_id uuid not null references public.profiles (id) on delete restrict,
  status text not null default 'DRAFT',
  notes text,
  inspected_at timestamptz,
  damage_report text,
  stain_report text,
  photo_paths text[] not null default '{}',
  constraint quality_checks_status_check check (
    status in ('DRAFT', 'PASSED', 'FAILED')
  )
);

create table public.quality_check_items (
  id uuid primary key default gen_random_uuid(),
  quality_check_id uuid not null references public.quality_checks (id) on delete cascade,
  template_item_id uuid references public.qc_template_items (id) on delete set null,
  label_snapshot text not null,
  is_passed boolean,
  notes text,
  is_required_snapshot boolean not null default false,
  constraint quality_check_items_label_not_blank check (btrim(label_snapshot) <> '')
);

create index quality_check_items_quality_check_id_idx
  on public.quality_check_items (quality_check_id);

-- ---------------------------------------------------------------------------
-- Operations: Notifications, Audit, Settings
-- ---------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  entity_type text,
  entity_id uuid,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index notifications_recipient_read_created_idx
  on public.notifications (recipient_id, is_read, created_at desc);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  old_values jsonb,
  new_values jsonb,
  ip_address inet,
  created_at timestamptz not null default now()
);

create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index audit_logs_user_created_idx on public.audit_logs (user_id, created_at desc);

create table public.business_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value jsonb not null,
  updated_by uuid references public.profiles (id) on delete restrict,
  updated_at timestamptz not null default now()
);

create trigger business_settings_set_updated_at
before update on public.business_settings
for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Infrastructure: Idempotency
-- ---------------------------------------------------------------------------

create table public.idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null,
  request_hash text not null,
  response_status integer,
  response_body jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint idempotency_keys_user_endpoint_key_unique unique (user_id, endpoint, key)
);

create index idempotency_keys_expires_at_idx on public.idempotency_keys (expires_at);

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- MIGRATION: 20261223000002_permission_helpers.sql
-- <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

-- LaundryOS — helper otorisasi untuk RLS.
-- Semua fungsi security definer dengan search_path kosong agar tidak dapat dibajak.

create or replace function private.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  where p.id = (select auth.uid())
  limit 1;
$$;

create or replace function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
  );
$$;

create or replace function private.has_permission(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.role_permissions rp on rp.role_id = p.role_id
    join public.permissions perm on perm.id = rp.permission_id
    where p.id = (select auth.uid())
      and p.is_active = true
      and perm.code = p_code
  );
$$;

-- Helper hanya untuk role aplikasi yang terautentikasi; anon tidak boleh memanggil.
revoke all on function private.current_profile_id() from public;
revoke all on function private.is_active_user() from public;
revoke all on function private.has_permission(text) from public;
revoke all on function private.set_updated_at() from public;

grant usage on schema private to authenticated, service_role;
grant execute on function private.current_profile_id() to authenticated, service_role;
grant execute on function private.is_active_user() to authenticated, service_role;
grant execute on function private.has_permission(text) to authenticated, service_role;
grant execute on function private.set_updated_at() to authenticated, service_role;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- MIGRATION: 20261223000003_rls_policies.sql
-- <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

-- LaundryOS — Row Level Security untuk seluruh tabel public.
-- Service role tetap melewati RLS dan hanya dipakai di server setelah otorisasi eksplisit.

-- Hak akses dasar: anon tidak punya akses langsung ke tabel aplikasi.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

-- ---------------------------------------------------------------------------
-- Auth / Employee
-- ---------------------------------------------------------------------------

alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;

-- Metadata role/permission boleh dibaca semua user yang punya profil (termasuk
-- nonaktif) agar aplikasi dapat membedakan akun nonaktif dari sesi tidak valid.
create policy roles_select_authenticated
  on public.roles for select to authenticated
  using ((select private.current_profile_id()) is not null);

create policy permissions_select_authenticated
  on public.permissions for select to authenticated
  using ((select private.current_profile_id()) is not null);

create policy role_permissions_select_authenticated
  on public.role_permissions for select to authenticated
  using ((select private.current_profile_id()) is not null);

create policy profiles_select_self_or_employee_viewer
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select private.has_permission('employees.view'))
  );

create policy profiles_update_employee_manager
  on public.profiles for update to authenticated
  using ((select private.has_permission('employees.manage')))
  with check ((select private.has_permission('employees.manage')));

-- ---------------------------------------------------------------------------
-- Customer
-- ---------------------------------------------------------------------------

alter table public.customers enable row level security;

create policy customers_select_viewer
  on public.customers for select to authenticated
  using ((select private.has_permission('customers.view')));

create policy customers_insert_manager
  on public.customers for insert to authenticated
  with check ((select private.has_permission('customers.manage')));

create policy customers_update_manager
  on public.customers for update to authenticated
  using ((select private.has_permission('customers.manage')))
  with check ((select private.has_permission('customers.manage')));

-- ---------------------------------------------------------------------------
-- Services
-- ---------------------------------------------------------------------------

alter table public.services enable row level security;
alter table public.service_price_histories enable row level security;

create policy services_select_viewer
  on public.services for select to authenticated
  using ((select private.has_permission('services.view')));

create policy services_insert_manager
  on public.services for insert to authenticated
  with check ((select private.has_permission('services.manage')));

create policy services_update_manager
  on public.services for update to authenticated
  using ((select private.has_permission('services.manage')))
  with check ((select private.has_permission('services.manage')));

create policy service_price_histories_select_viewer
  on public.service_price_histories for select to authenticated
  using ((select private.has_permission('services.view')));

create policy service_price_histories_insert_manager
  on public.service_price_histories for insert to authenticated
  with check ((select private.has_permission('services.manage')));

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_histories enable row level security;
alter table public.order_qr_codes enable row level security;

create policy orders_select_viewer
  on public.orders for select to authenticated
  using ((select private.has_permission('orders.view')));

create policy orders_insert_creator
  on public.orders for insert to authenticated
  with check ((select private.has_permission('orders.create')));

create policy orders_update_authorized
  on public.orders for update to authenticated
  using (
    (select private.has_permission('orders.update'))
    or (select private.has_permission('orders.correct'))
    or (select private.has_permission('orders.cancel'))
  )
  with check (
    (select private.has_permission('orders.update'))
    or (select private.has_permission('orders.correct'))
    or (select private.has_permission('orders.cancel'))
  );

create policy order_items_select_viewer
  on public.order_items for select to authenticated
  using ((select private.has_permission('orders.view')));

create policy order_items_insert_authorized
  on public.order_items for insert to authenticated
  with check (
    (select private.has_permission('orders.create'))
    or (select private.has_permission('orders.update'))
    or (select private.has_permission('orders.correct'))
    or (select private.has_permission('orders.recalculate'))
  );

create policy order_items_update_authorized
  on public.order_items for update to authenticated
  using (
    (select private.has_permission('orders.update'))
    or (select private.has_permission('orders.correct'))
    or (select private.has_permission('orders.recalculate'))
  )
  with check (
    (select private.has_permission('orders.update'))
    or (select private.has_permission('orders.correct'))
    or (select private.has_permission('orders.recalculate'))
  );

create policy order_items_delete_authorized
  on public.order_items for delete to authenticated
  using (
    (select private.has_permission('orders.update'))
    or (select private.has_permission('orders.correct'))
  );

create policy order_status_histories_select_viewer
  on public.order_status_histories for select to authenticated
  using (
    (select private.has_permission('workflow.view'))
    or (select private.has_permission('orders.view'))
  );

-- Riwayat status bersifat append-only: tidak ada policy update/delete.
create policy order_status_histories_insert_authorized
  on public.order_status_histories for insert to authenticated
  with check (
    (select private.has_permission('workflow.transition'))
    or (select private.has_permission('workflow.correct'))
    or (select private.has_permission('orders.create'))
    or (select private.has_permission('orders.cancel'))
  );

create policy order_qr_codes_select_viewer
  on public.order_qr_codes for select to authenticated
  using ((select private.has_permission('orders.view')));

create policy order_qr_codes_insert_authorized
  on public.order_qr_codes for insert to authenticated
  with check (
    (select private.has_permission('orders.create'))
    or (select private.has_permission('orders.update'))
  );

create policy order_qr_codes_update_authorized
  on public.order_qr_codes for update to authenticated
  using ((select private.has_permission('orders.update')))
  with check ((select private.has_permission('orders.update')));

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------

alter table public.payments enable row level security;
alter table public.payment_reversals enable row level security;

create policy payments_select_viewer
  on public.payments for select to authenticated
  using ((select private.has_permission('payments.view')));

create policy payments_insert_manager
  on public.payments for insert to authenticated
  with check ((select private.has_permission('payments.manage')));

create policy payments_update_verifier
  on public.payments for update to authenticated
  using ((select private.has_permission('payments.verify')))
  with check ((select private.has_permission('payments.verify')));

create policy payment_reversals_select_viewer
  on public.payment_reversals for select to authenticated
  using ((select private.has_permission('payments.view')));

create policy payment_reversals_insert_reverser
  on public.payment_reversals for insert to authenticated
  with check ((select private.has_permission('payments.reverse')));

-- ---------------------------------------------------------------------------
-- Inventory
-- ---------------------------------------------------------------------------

alter table public.inventory_categories enable row level security;
alter table public.suppliers enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_transactions enable row level security;

create policy inventory_categories_select_viewer
  on public.inventory_categories for select to authenticated
  using ((select private.has_permission('inventory.view')));

create policy inventory_categories_insert_manager
  on public.inventory_categories for insert to authenticated
  with check ((select private.has_permission('inventory.manage')));

create policy inventory_categories_update_manager
  on public.inventory_categories for update to authenticated
  using ((select private.has_permission('inventory.manage')))
  with check ((select private.has_permission('inventory.manage')));

create policy suppliers_select_viewer
  on public.suppliers for select to authenticated
  using ((select private.has_permission('inventory.view')));

create policy suppliers_insert_manager
  on public.suppliers for insert to authenticated
  with check ((select private.has_permission('inventory.manage')));

create policy suppliers_update_manager
  on public.suppliers for update to authenticated
  using ((select private.has_permission('inventory.manage')))
  with check ((select private.has_permission('inventory.manage')));

create policy inventory_items_select_viewer
  on public.inventory_items for select to authenticated
  using ((select private.has_permission('inventory.view')));

create policy inventory_items_insert_manager
  on public.inventory_items for insert to authenticated
  with check ((select private.has_permission('inventory.manage')));

create policy inventory_items_update_manager
  on public.inventory_items for update to authenticated
  using ((select private.has_permission('inventory.manage')))
  with check ((select private.has_permission('inventory.manage')));

create policy inventory_transactions_select_viewer
  on public.inventory_transactions for select to authenticated
  using ((select private.has_permission('inventory.view')));

-- Transaksi stok append-only: tidak ada policy update/delete.
create policy inventory_transactions_insert_manager
  on public.inventory_transactions for insert to authenticated
  with check ((select private.has_permission('inventory.manage')));

-- ---------------------------------------------------------------------------
-- Finance
-- ---------------------------------------------------------------------------

alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;

create policy expense_categories_select_viewer
  on public.expense_categories for select to authenticated
  using ((select private.has_permission('expenses.view')));

create policy expense_categories_insert_manager
  on public.expense_categories for insert to authenticated
  with check ((select private.has_permission('expenses.manage')));

create policy expense_categories_update_manager
  on public.expense_categories for update to authenticated
  using ((select private.has_permission('expenses.manage')))
  with check ((select private.has_permission('expenses.manage')));

create policy expenses_select_viewer
  on public.expenses for select to authenticated
  using ((select private.has_permission('expenses.view')));

create policy expenses_insert_creator
  on public.expenses for insert to authenticated
  with check ((select private.has_permission('expenses.create')));

create policy expenses_update_manager
  on public.expenses for update to authenticated
  using ((select private.has_permission('expenses.manage')))
  with check ((select private.has_permission('expenses.manage')));

-- ---------------------------------------------------------------------------
-- Quality Control
-- ---------------------------------------------------------------------------

alter table public.qc_templates enable row level security;
alter table public.qc_template_items enable row level security;
alter table public.quality_checks enable row level security;
alter table public.quality_check_items enable row level security;

create policy qc_templates_select_viewer
  on public.qc_templates for select to authenticated
  using ((select private.has_permission('qc.view')));

create policy qc_templates_insert_manager
  on public.qc_templates for insert to authenticated
  with check ((select private.has_permission('settings.manage')));

create policy qc_templates_update_manager
  on public.qc_templates for update to authenticated
  using ((select private.has_permission('settings.manage')))
  with check ((select private.has_permission('settings.manage')));

create policy qc_template_items_select_viewer
  on public.qc_template_items for select to authenticated
  using ((select private.has_permission('qc.view')));

create policy qc_template_items_insert_manager
  on public.qc_template_items for insert to authenticated
  with check ((select private.has_permission('settings.manage')));

create policy qc_template_items_update_manager
  on public.qc_template_items for update to authenticated
  using ((select private.has_permission('settings.manage')))
  with check ((select private.has_permission('settings.manage')));

create policy qc_template_items_delete_manager
  on public.qc_template_items for delete to authenticated
  using ((select private.has_permission('settings.manage')));

create policy quality_checks_select_viewer
  on public.quality_checks for select to authenticated
  using ((select private.has_permission('qc.view')));

create policy quality_checks_insert_performer
  on public.quality_checks for insert to authenticated
  with check ((select private.has_permission('qc.perform')));

create policy quality_checks_update_performer
  on public.quality_checks for update to authenticated
  using ((select private.has_permission('qc.perform')))
  with check ((select private.has_permission('qc.perform')));

create policy quality_check_items_select_viewer
  on public.quality_check_items for select to authenticated
  using ((select private.has_permission('qc.view')));

create policy quality_check_items_insert_performer
  on public.quality_check_items for insert to authenticated
  with check ((select private.has_permission('qc.perform')));

create policy quality_check_items_update_performer
  on public.quality_check_items for update to authenticated
  using ((select private.has_permission('qc.perform')))
  with check ((select private.has_permission('qc.perform')));

-- Item QC hanya boleh dihapus saat pemeriksaan masih DRAFT.
create policy quality_check_items_delete_draft_performer
  on public.quality_check_items for delete to authenticated
  using (
    (select private.has_permission('qc.perform'))
    and exists (
      select 1
      from public.quality_checks qc
      where qc.id = quality_check_items.quality_check_id
        and qc.status = 'DRAFT'
    )
  );

-- ---------------------------------------------------------------------------
-- Operations: Notifications, Audit, Settings
-- ---------------------------------------------------------------------------

alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.business_settings enable row level security;

create policy notifications_select_own
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

create policy notifications_update_own
  on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

-- audit_logs hanya dapat dibaca pemilik audit.view.
-- Insert hanya melalui RPC/trigger/service role; update/delete tidak diizinkan.
create policy audit_logs_select_auditor
  on public.audit_logs for select to authenticated
  using ((select private.has_permission('audit.view')));

create policy business_settings_select_active
  on public.business_settings for select to authenticated
  using ((select private.is_active_user()));

create policy business_settings_insert_manager
  on public.business_settings for insert to authenticated
  with check ((select private.has_permission('settings.manage')));

create policy business_settings_update_manager
  on public.business_settings for update to authenticated
  using ((select private.has_permission('settings.manage')))
  with check ((select private.has_permission('settings.manage')));

-- ---------------------------------------------------------------------------
-- Infrastructure: Idempotency
-- ---------------------------------------------------------------------------

alter table public.idempotency_keys enable row level security;

create policy idempotency_keys_select_own
  on public.idempotency_keys for select to authenticated
  using (user_id = (select auth.uid()));

create policy idempotency_keys_insert_own
  on public.idempotency_keys for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy idempotency_keys_update_own
  on public.idempotency_keys for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- MIGRATION: 20261223000004_phase2_rpcs.sql
-- <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

-- LaundryOS — Fase 2 Core Management
-- RPC transaksional untuk customer, layanan, pesanan, QR dasar, dan idempotency.
-- Semua RPC security definer dengan search_path kosong dan cek permission eksplisit.

alter table public.orders
  add column if not exists internal_notes text;

-- ---------------------------------------------------------------------------
-- Helper internal
-- ---------------------------------------------------------------------------

create or replace function private.assert_permission(p_code text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'UNAUTHENTICATED:Sesi tidak valid.';
  end if;

  if not private.has_permission(p_code) then
    raise exception using errcode = '42501', message = 'FORBIDDEN:Anda tidak memiliki akses.';
  end if;
end;
$$;

create or replace function private.write_audit(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_old jsonb,
  p_new jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_logs (
    user_id, action, entity_type, entity_id, old_values, new_values
  )
  values (
    auth.uid(), p_action, p_entity_type, p_entity_id, p_old, p_new
  );
end;
$$;

create or replace function private.order_net_paid(p_order_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    coalesce((
      select sum(p.amount)
      from public.payments p
      where p.order_id = p_order_id
        and p.verification_status = 'VERIFIED'
    ), 0)
    - coalesce((
      select sum(r.amount)
      from public.payment_reversals r
      join public.payments p on p.id = r.payment_id
      where p.order_id = p_order_id
    ), 0),
    0
  )::bigint;
$$;

create or replace function private.payment_status_for_order(p_order_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_paid bigint;
begin
  select total_amount into v_total from public.orders where id = p_order_id;
  v_paid := private.order_net_paid(p_order_id);

  if v_paid <= 0 then
    return 'UNPAID';
  elsif v_paid < coalesce(v_total, 0) then
    return 'PARTIAL';
  else
    return 'PAID';
  end if;
end;
$$;

-- Normalisasi item pesanan dari data layanan di database. Harga, nama, tipe,
-- unit, dan subtotal dihitung server; payload client hanya service_id, quantity, notes.
create or replace function private.build_order_items(
  p_items jsonb,
  p_estimated_weight numeric,
  p_actual_weight numeric,
  p_require_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_service record;
  v_result jsonb := '[]'::jsonb;
  v_per_kg_count integer := 0;
  v_quantity numeric;
  v_weight numeric := coalesce(p_actual_weight, p_estimated_weight);
  v_unit text;
  v_subtotal bigint;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Pesanan minimal memiliki satu item.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if nullif(v_item->>'service_id', '') is null then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Layanan item wajib dipilih.';
    end if;

    select s.id, s.name, s.pricing_type, s.current_price, s.minimum_quantity, s.is_active
      into v_service
      from public.services s
      where s.id = (v_item->>'service_id')::uuid;

    if not found then
      raise exception using errcode = 'P0002', message = 'NOT_FOUND:Layanan tidak ditemukan.';
    end if;

    if p_require_active and not v_service.is_active then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Layanan nonaktif tidak dapat dipakai untuk pesanan baru.';
    end if;

    if nullif(v_item->>'quantity', '') is null then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Jumlah item wajib diisi.';
    end if;

    v_quantity := (v_item->>'quantity')::numeric;

    if v_quantity <= 0 then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Jumlah item harus lebih dari 0.';
    end if;

    if v_service.pricing_type = 'PER_KG' then
      v_per_kg_count := v_per_kg_count + 1;

      if v_weight is null or v_weight <= 0 then
        raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Berat aktual atau estimasi wajib untuk layanan kiloan.';
      end if;

      if v_quantity <> v_weight then
        raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Jumlah item kiloan harus sama dengan berat pesanan.';
      end if;

      if v_service.minimum_quantity > 0 and v_quantity < v_service.minimum_quantity then
        raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Berat di bawah minimum layanan.';
      end if;

      v_unit := 'kg';
      v_subtotal := round(v_quantity * v_service.current_price)::bigint;
    else
      if v_quantity <> trunc(v_quantity) then
        raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Jumlah item harus bilangan bulat.';
      end if;

      if v_service.minimum_quantity > 0 and v_quantity < v_service.minimum_quantity then
        raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Jumlah item di bawah minimum layanan.';
      end if;

      v_unit := 'pcs';
      v_subtotal := (v_quantity::bigint) * v_service.current_price;
    end if;

    if v_subtotal < 0 then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Subtotal item tidak boleh negatif.';
    end if;

    v_result := v_result || jsonb_build_object(
      'service_id', v_service.id,
      'service_name_snapshot', v_service.name,
      'pricing_type_snapshot', v_service.pricing_type,
      'unit_price_snapshot', v_service.current_price,
      'quantity', v_quantity,
      'unit', v_unit,
      'subtotal', v_subtotal,
      'notes', nullif(btrim(coalesce(v_item->>'notes', '')), '')
    );
  end loop;

  if v_per_kg_count > 1 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Maksimal satu item kiloan per pesanan.';
  end if;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Generate nomor pesanan unik harian
-- ---------------------------------------------------------------------------

create or replace function public.generate_order_number(p_order_date timestamptz default now())
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_format text;
  v_date text;
  v_prefix text;
  v_match text[];
  v_seq_width integer := 4;
  v_suffix text := '';
  v_next integer;
  v_number text;
begin
  perform private.assert_permission('orders.create');

  select coalesce(
    (
      select s.setting_value #>> '{}'
      from public.business_settings s
      where s.setting_key = 'order.number_format'
    ),
    'LDR-{YYYYMMDD}-{SEQ:4}'
  )
  into v_format;

  v_date := to_char(p_order_date at time zone 'Asia/Jakarta', 'YYYYMMDD');
  v_format := replace(v_format, '{YYYYMMDD}', v_date);

  v_match := regexp_match(v_format, '\{SEQ:([0-9]+)\}');

  if v_match is null then
    v_prefix := v_format;
  else
    v_seq_width := greatest(1, least(9, v_match[1]::integer));
    v_prefix := split_part(v_format, '{SEQ:', 1);
    v_suffix := substr(
      v_format,
      position('{SEQ:' in v_format) + length('{SEQ:') + length(v_match[1]) + 1
    );
  end if;

  perform pg_advisory_xact_lock(hashtext('order_number:' || v_prefix));

  select coalesce(
    max(
      nullif(
        regexp_replace(
          substr(o.order_number, length(v_prefix) + 1),
          '[^0-9].*$',
          ''
        ),
        ''
      )::integer
    ),
    0
  ) + 1
  into v_next
  from public.orders o
  where left(o.order_number, length(v_prefix)) = v_prefix;

  v_number := v_prefix || lpad(v_next::text, v_seq_width, '0') || v_suffix;
  return v_number;
end;
$$;

-- ---------------------------------------------------------------------------
-- Customer
-- ---------------------------------------------------------------------------

create or replace function public.save_customer(
  p_customer_id uuid,
  p_name text,
  p_phone text,
  p_address text,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_old jsonb;
  v_row public.customers%rowtype;
begin
  perform private.assert_permission('customers.manage');

  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nama pelanggan harus 2 sampai 120 karakter.';
  end if;

  if v_phone is not null and length(v_phone) > 30 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nomor telepon maksimal 30 karakter.';
  end if;

  if p_customer_id is null then
    insert into public.customers (name, phone, address, notes)
    values (v_name, v_phone, v_address, v_notes)
    returning * into v_row;

    perform private.write_audit(
      'customer.create',
      'customers',
      v_row.id,
      null,
      jsonb_build_object('name', v_row.name, 'phone', v_row.phone, 'is_active', v_row.is_active)
    );
  else
    select * into v_row from public.customers where id = p_customer_id for update;

    if not found then
      raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pelanggan tidak ditemukan.';
    end if;

    v_old := to_jsonb(v_row);

    update public.customers
    set name = v_name,
        phone = v_phone,
        address = v_address,
        notes = v_notes
    where id = p_customer_id
    returning * into v_row;

    perform private.write_audit(
      'customer.update',
      'customers',
      v_row.id,
      jsonb_build_object('name', v_old->>'name', 'phone', v_old->>'phone', 'address', v_old->>'address', 'notes', v_old->>'notes'),
      jsonb_build_object('name', v_row.name, 'phone', v_row.phone, 'address', v_row.address, 'notes', v_row.notes)
    );
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'name', v_row.name,
    'phone', v_row.phone,
    'phone_normalized', v_row.phone_normalized,
    'address', v_row.address,
    'notes', v_row.notes,
    'is_active', v_row.is_active,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at
  );
end;
$$;

create or replace function public.set_customer_status(
  p_customer_id uuid,
  p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.customers%rowtype;
  v_old_active boolean;
begin
  perform private.assert_permission('customers.manage');

  select * into v_row from public.customers where id = p_customer_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pelanggan tidak ditemukan.';
  end if;

  v_old_active := v_row.is_active;

  update public.customers
  set is_active = coalesce(p_is_active, true)
  where id = p_customer_id
  returning * into v_row;

  perform private.write_audit(
    'customer.status.change',
    'customers',
    v_row.id,
    jsonb_build_object('is_active', v_old_active),
    jsonb_build_object('is_active', v_row.is_active)
  );

  return jsonb_build_object('id', v_row.id, 'is_active', v_row.is_active, 'updated_at', v_row.updated_at);
end;
$$;

-- ---------------------------------------------------------------------------
-- Layanan
-- ---------------------------------------------------------------------------

create or replace function public.create_service(
  p_name text,
  p_description text,
  p_category text,
  p_pricing_type text,
  p_current_price bigint,
  p_minimum_quantity numeric,
  p_estimated_duration_hours integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_row public.services%rowtype;
begin
  perform private.assert_permission('services.manage');

  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nama layanan harus 2 sampai 120 karakter.';
  end if;

  if p_pricing_type not in ('PER_KG', 'PER_ITEM', 'FIXED') then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Tipe harga layanan tidak valid.';
  end if;

  if p_current_price is null or p_current_price < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Harga layanan tidak boleh negatif.';
  end if;

  if p_minimum_quantity is null or p_minimum_quantity < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Minimum quantity tidak boleh negatif.';
  end if;

  if p_estimated_duration_hours is null or p_estimated_duration_hours < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Estimasi durasi tidak boleh negatif.';
  end if;

  insert into public.services (
    name, description, category, pricing_type, current_price,
    minimum_quantity, estimated_duration_hours
  )
  values (
    v_name,
    nullif(btrim(coalesce(p_description, '')), ''),
    nullif(btrim(coalesce(p_category, '')), ''),
    p_pricing_type,
    p_current_price,
    p_minimum_quantity,
    p_estimated_duration_hours
  )
  returning * into v_row;

  perform private.write_audit(
    'service.create',
    'services',
    v_row.id,
    null,
    to_jsonb(v_row)
  );

  return to_jsonb(v_row);
end;
$$;

create or replace function public.update_service(
  p_service_id uuid,
  p_name text,
  p_description text,
  p_category text,
  p_pricing_type text,
  p_current_price bigint,
  p_minimum_quantity numeric,
  p_estimated_duration_hours integer,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_old public.services%rowtype;
  v_row public.services%rowtype;
begin
  perform private.assert_permission('services.manage');

  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nama layanan harus 2 sampai 120 karakter.';
  end if;

  if p_pricing_type not in ('PER_KG', 'PER_ITEM', 'FIXED') then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Tipe harga layanan tidak valid.';
  end if;

  if p_current_price is null or p_current_price < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Harga layanan tidak boleh negatif.';
  end if;

  if p_minimum_quantity is null or p_minimum_quantity < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Minimum quantity tidak boleh negatif.';
  end if;

  if p_estimated_duration_hours is null or p_estimated_duration_hours < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Estimasi durasi tidak boleh negatif.';
  end if;

  select * into v_old from public.services where id = p_service_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Layanan tidak ditemukan.';
  end if;

  update public.services
  set name = v_name,
      description = nullif(btrim(coalesce(p_description, '')), ''),
      category = nullif(btrim(coalesce(p_category, '')), ''),
      pricing_type = p_pricing_type,
      current_price = p_current_price,
      minimum_quantity = p_minimum_quantity,
      estimated_duration_hours = p_estimated_duration_hours
  where id = p_service_id
  returning * into v_row;

  if v_old.current_price <> v_row.current_price then
    insert into public.service_price_histories (
      service_id, old_price, new_price, changed_by, reason
    )
    values (
      v_row.id,
      v_old.current_price,
      v_row.current_price,
      auth.uid(),
      nullif(btrim(coalesce(p_reason, '')), '')
    );

    perform private.write_audit(
      'service.price.changed',
      'services',
      v_row.id,
      jsonb_build_object('current_price', v_old.current_price),
      jsonb_build_object('current_price', v_row.current_price, 'reason', nullif(btrim(coalesce(p_reason, '')), ''))
    );
  end if;

  perform private.write_audit(
    'service.update',
    'services',
    v_row.id,
    jsonb_build_object(
      'name', v_old.name,
      'category', v_old.category,
      'pricing_type', v_old.pricing_type,
      'current_price', v_old.current_price,
      'minimum_quantity', v_old.minimum_quantity,
      'estimated_duration_hours', v_old.estimated_duration_hours,
      'description', v_old.description
    ),
    jsonb_build_object(
      'name', v_row.name,
      'category', v_row.category,
      'pricing_type', v_row.pricing_type,
      'current_price', v_row.current_price,
      'minimum_quantity', v_row.minimum_quantity,
      'estimated_duration_hours', v_row.estimated_duration_hours,
      'description', v_row.description
    )
  );

  return to_jsonb(v_row);
end;
$$;

create or replace function public.set_service_status(
  p_service_id uuid,
  p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.services%rowtype;
  v_old_active boolean;
begin
  perform private.assert_permission('services.manage');

  select * into v_row from public.services where id = p_service_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Layanan tidak ditemukan.';
  end if;

  v_old_active := v_row.is_active;

  update public.services
  set is_active = coalesce(p_is_active, true)
  where id = p_service_id
  returning * into v_row;

  perform private.write_audit(
    'service.status.change',
    'services',
    v_row.id,
    jsonb_build_object('is_active', v_old_active),
    jsonb_build_object('is_active', v_row.is_active)
  );

  return to_jsonb(v_row);
end;
$$;

-- ---------------------------------------------------------------------------
-- Pesanan
-- ---------------------------------------------------------------------------

create or replace function public.create_order(
  p_customer_id uuid,
  p_order_date timestamptz,
  p_due_date timestamptz,
  p_estimated_weight numeric,
  p_actual_weight numeric,
  p_discount bigint,
  p_additional_charges bigint,
  p_notes text,
  p_internal_notes text,
  p_items jsonb,
  p_qr_token_hash text,
  p_qr_token_ciphertext text,
  p_idempotency_key text default null,
  p_request_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.idempotency_keys%rowtype;
  v_customer_active boolean;
  v_items jsonb;
  v_subtotal bigint;
  v_total bigint;
  v_discount bigint := coalesce(p_discount, 0);
  v_additional bigint := coalesce(p_additional_charges, 0);
  v_order_id uuid;
  v_order_number text;
  v_item jsonb;
  v_item_count integer := 0;
  v_response jsonb;
begin
  perform private.assert_permission('orders.create');

  if nullif(btrim(coalesce(p_idempotency_key, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Idempotency-Key wajib diisi.';
  end if;

  if length(p_idempotency_key) > 200 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Idempotency-Key terlalu panjang.';
  end if;

  if p_request_hash is null or btrim(p_request_hash) = '' then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Request hash wajib diisi.';
  end if;

  select * into v_existing
  from public.idempotency_keys
  where user_id = v_user_id
    and endpoint = '/orders'
    and key = p_idempotency_key
  for update;

  if found then
    if v_existing.request_hash = p_request_hash then
      return v_existing.response_body;
    end if;

    raise exception using errcode = 'P0001', message = 'CONFLICT:Idempotency-Key sudah dipakai untuk data berbeda.';
  end if;

  select is_active into v_customer_active from public.customers where id = p_customer_id;
  if v_customer_active is null then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pelanggan tidak ditemukan.';
  end if;
  if not v_customer_active then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Pelanggan nonaktif tidak dapat dipakai untuk pesanan baru.';
  end if;

  if v_discount < 0 or v_additional < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Diskon dan biaya tambahan tidak boleh negatif.';
  end if;

  v_items := private.build_order_items(p_items, p_estimated_weight, p_actual_weight, true);

  select coalesce(sum((item->>'subtotal')::bigint), 0)
    into v_subtotal
    from jsonb_array_elements(v_items) item;

  v_total := v_subtotal + v_additional - v_discount;
  if v_total < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Diskon tidak boleh melebihi subtotal dan biaya tambahan.';
  end if;

  if nullif(btrim(coalesce(p_qr_token_hash, '')), '') is null
     or nullif(btrim(coalesce(p_qr_token_ciphertext, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Token QR wajib disiapkan.';
  end if;

  v_order_number := public.generate_order_number(coalesce(p_order_date, now()));

  insert into public.orders (
    order_number, customer_id, received_by, order_status, payment_status,
    order_date, due_date, estimated_weight, actual_weight,
    subtotal, discount, additional_charges, total_amount,
    notes, internal_notes
  )
  values (
    v_order_number,
    p_customer_id,
    v_user_id,
    'RECEIVED',
    'UNPAID',
    coalesce(p_order_date, now()),
    p_due_date,
    p_estimated_weight,
    p_actual_weight,
    v_subtotal,
    v_discount,
    v_additional,
    v_total,
    nullif(btrim(coalesce(p_notes, '')), ''),
    nullif(btrim(coalesce(p_internal_notes, '')), '')
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(v_items) loop
    v_item_count := v_item_count + 1;
    insert into public.order_items (
      order_id, service_id, service_name_snapshot, pricing_type_snapshot,
      unit_price_snapshot, quantity, unit, subtotal, notes
    )
    values (
      v_order_id,
      (v_item->>'service_id')::uuid,
      v_item->>'service_name_snapshot',
      v_item->>'pricing_type_snapshot',
      (v_item->>'unit_price_snapshot')::bigint,
      (v_item->>'quantity')::numeric,
      v_item->>'unit',
      (v_item->>'subtotal')::bigint,
      v_item->>'notes'
    );
  end loop;

  insert into public.order_status_histories (
    order_id, previous_status, new_status, changed_by, notes
  )
  values (v_order_id, null, 'RECEIVED', v_user_id, 'Pesanan dibuat');

  insert into public.order_qr_codes (order_id, token_hash, token_ciphertext)
  values (v_order_id, p_qr_token_hash, p_qr_token_ciphertext);

  perform private.write_audit(
    'order.create',
    'orders',
    v_order_id,
    null,
    jsonb_build_object(
      'order_number', v_order_number,
      'customer_id', p_customer_id,
      'subtotal', v_subtotal,
      'discount', v_discount,
      'additional_charges', v_additional,
      'total_amount', v_total,
      'item_count', v_item_count
    )
  );

  v_response := jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number
  );

  insert into public.idempotency_keys (
    key, user_id, endpoint, request_hash, response_status, response_body, expires_at
  )
  values (
    p_idempotency_key,
    v_user_id,
    '/orders',
    p_request_hash,
    201,
    v_response,
    now() + interval '24 hours'
  );

  return v_response;
end;
$$;

create or replace function public.update_order(
  p_order_id uuid,
  p_customer_id uuid,
  p_due_date timestamptz,
  p_estimated_weight numeric,
  p_actual_weight numeric,
  p_discount bigint,
  p_additional_charges bigint,
  p_notes text,
  p_internal_notes text,
  p_items jsonb,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_customer_active boolean;
  v_items jsonb;
  v_subtotal bigint;
  v_total bigint;
  v_discount bigint := coalesce(p_discount, 0);
  v_additional bigint := coalesce(p_additional_charges, 0);
  v_old_items jsonb;
  v_old jsonb;
  v_paid bigint;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_action text;
  v_item jsonb;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pesanan tidak ditemukan.';
  end if;

  if v_order.order_status = 'RECEIVED' then
    perform private.assert_permission('orders.update');
    v_action := 'order.update';
  else
    perform private.assert_permission('orders.correct');
    if v_reason is null then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Alasan koreksi wajib diisi.';
    end if;
    v_action := 'order.correct';
  end if;

  select is_active into v_customer_active from public.customers where id = p_customer_id;
  if v_customer_active is null then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pelanggan tidak ditemukan.';
  end if;
  if p_customer_id <> v_order.customer_id and not v_customer_active then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Pelanggan nonaktif tidak dapat dipakai untuk pesanan.';
  end if;

  if v_discount < 0 or v_additional < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Diskon dan biaya tambahan tidak boleh negatif.';
  end if;

  -- Saat masih RECEIVED layanan baru harus aktif; koreksi owner boleh memakai
  -- layanan nonaktif agar histori lama tetap dapat dikoreksi.
  v_items := private.build_order_items(
    p_items,
    p_estimated_weight,
    p_actual_weight,
    v_order.order_status = 'RECEIVED'
  );

  select coalesce(sum((item->>'subtotal')::bigint), 0)
    into v_subtotal
    from jsonb_array_elements(v_items) item;

  v_total := v_subtotal + v_additional - v_discount;
  if v_total < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Diskon tidak boleh melebihi subtotal dan biaya tambahan.';
  end if;

  v_paid := private.order_net_paid(p_order_id);
  if v_total < v_paid then
    raise exception using errcode = 'P0001', message = 'OVERPAYMENT:Total baru lebih kecil dari pembayaran terverifikasi.';
  end if;

  select coalesce(jsonb_agg(to_jsonb(oi) order by oi.id), '[]'::jsonb)
    into v_old_items
    from public.order_items oi
    where oi.order_id = p_order_id;

  v_old := jsonb_build_object(
    'customer_id', v_order.customer_id,
    'due_date', v_order.due_date,
    'estimated_weight', v_order.estimated_weight,
    'actual_weight', v_order.actual_weight,
    'subtotal', v_order.subtotal,
    'discount', v_order.discount,
    'additional_charges', v_order.additional_charges,
    'total_amount', v_order.total_amount,
    'notes', v_order.notes,
    'internal_notes', v_order.internal_notes,
    'items', v_old_items
  );

  delete from public.order_items where order_id = p_order_id;

  for v_item in select * from jsonb_array_elements(v_items) loop
    insert into public.order_items (
      order_id, service_id, service_name_snapshot, pricing_type_snapshot,
      unit_price_snapshot, quantity, unit, subtotal, notes
    )
    values (
      p_order_id,
      (v_item->>'service_id')::uuid,
      v_item->>'service_name_snapshot',
      v_item->>'pricing_type_snapshot',
      (v_item->>'unit_price_snapshot')::bigint,
      (v_item->>'quantity')::numeric,
      v_item->>'unit',
      (v_item->>'subtotal')::bigint,
      v_item->>'notes'
    );
  end loop;

  update public.orders
  set customer_id = p_customer_id,
      due_date = p_due_date,
      estimated_weight = p_estimated_weight,
      actual_weight = p_actual_weight,
      subtotal = v_subtotal,
      discount = v_discount,
      additional_charges = v_additional,
      total_amount = v_total,
      payment_status = case
        when v_paid <= 0 then 'UNPAID'
        when v_paid < v_total then 'PARTIAL'
        else 'PAID'
      end,
      notes = nullif(btrim(coalesce(p_notes, '')), ''),
      internal_notes = nullif(btrim(coalesce(p_internal_notes, '')), '')
  where id = p_order_id;

  perform private.write_audit(
    v_action,
    'orders',
    p_order_id,
    v_old,
    jsonb_build_object(
      'customer_id', p_customer_id,
      'due_date', p_due_date,
      'estimated_weight', p_estimated_weight,
      'actual_weight', p_actual_weight,
      'subtotal', v_subtotal,
      'discount', v_discount,
      'additional_charges', v_additional,
      'total_amount', v_total,
      'notes', nullif(btrim(coalesce(p_notes, '')), ''),
      'internal_notes', nullif(btrim(coalesce(p_internal_notes, '')), ''),
      'reason', v_reason,
      'items', v_items
    )
  );

  return jsonb_build_object(
    'order_id', p_order_id,
    'subtotal', v_subtotal,
    'discount', v_discount,
    'additional_charges', v_additional,
    'total_amount', v_total
  );
end;
$$;

create or replace function public.cancel_order(
  p_order_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform private.assert_permission('orders.cancel');

  if v_reason = '' then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Alasan pembatalan wajib diisi.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pesanan tidak ditemukan.';
  end if;

  if v_order.order_status in ('COMPLETED', 'CANCELLED') then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:Pesanan tidak dapat dibatalkan.';
  end if;

  update public.orders
  set order_status = 'CANCELLED',
      cancellation_reason = v_reason,
      cancelled_at = now()
  where id = p_order_id;

  insert into public.order_status_histories (
    order_id, previous_status, new_status, changed_by, notes
  )
  values (
    p_order_id, v_order.order_status, 'CANCELLED', auth.uid(), v_reason
  );

  perform private.write_audit(
    'order.cancel',
    'orders',
    p_order_id,
    jsonb_build_object('order_status', v_order.order_status),
    jsonb_build_object('order_status', 'CANCELLED', 'cancellation_reason', v_reason)
  );

  return jsonb_build_object(
    'order_id', p_order_id,
    'order_status', 'CANCELLED',
    'cancelled_at', now()
  );
end;
$$;

create or replace function public.recalculate_order(
  p_order_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_weight numeric;
  v_quantity numeric;
  v_subtotal bigint;
  v_total bigint;
  v_paid bigint;
  v_old_total bigint;
  v_old_subtotal bigint;
  v_has_per_kg boolean := false;
begin
  perform private.assert_permission('orders.recalculate');

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pesanan tidak ditemukan.';
  end if;

  if v_order.order_status = 'CANCELLED' then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:Pesanan yang dibatalkan tidak dapat dihitung ulang.';
  end if;

  v_weight := coalesce(v_order.actual_weight, v_order.estimated_weight);
  v_old_subtotal := v_order.subtotal;
  v_old_total := v_order.total_amount;
  v_subtotal := 0;

  for v_item in
    select * from public.order_items where order_id = p_order_id order by id for update
  loop
    if v_item.pricing_type_snapshot = 'PER_KG' then
      v_has_per_kg := true;
      if v_weight is null or v_weight <= 0 then
        raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Berat aktual atau estimasi wajib untuk layanan kiloan.';
      end if;
      v_quantity := v_weight;
      v_subtotal := v_subtotal + round(v_quantity * v_item.unit_price_snapshot)::bigint;
    else
      v_quantity := v_item.quantity;
      v_subtotal := v_subtotal + (v_quantity::bigint * v_item.unit_price_snapshot);
    end if;

    update public.order_items
    set quantity = v_quantity,
        subtotal = case
          when v_item.pricing_type_snapshot = 'PER_KG'
            then round(v_quantity * v_item.unit_price_snapshot)::bigint
          else (v_quantity::bigint * v_item.unit_price_snapshot)
        end
    where id = v_item.id;
  end loop;

  if v_has_per_kg and (v_weight is null or v_weight <= 0) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Berat aktual atau estimasi wajib untuk layanan kiloan.';
  end if;

  v_total := v_subtotal + v_order.additional_charges - v_order.discount;
  if v_total < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Diskon tidak boleh melebihi subtotal dan biaya tambahan.';
  end if;

  v_paid := private.order_net_paid(p_order_id);
  if v_total < v_paid then
    raise exception using errcode = 'P0001', message = 'OVERPAYMENT:Total baru lebih kecil dari pembayaran terverifikasi.';
  end if;

  update public.orders
  set subtotal = v_subtotal,
      total_amount = v_total,
      payment_status = case
        when v_paid <= 0 then 'UNPAID'
        when v_paid < v_total then 'PARTIAL'
        else 'PAID'
      end
  where id = p_order_id;

  if v_subtotal <> v_old_subtotal or v_total <> v_old_total then
    perform private.write_audit(
      'order.recalculate',
      'orders',
      p_order_id,
      jsonb_build_object('subtotal', v_old_subtotal, 'total_amount', v_old_total),
      jsonb_build_object(
        'subtotal', v_subtotal,
        'total_amount', v_total,
        'actual_weight', v_order.actual_weight,
        'estimated_weight', v_order.estimated_weight,
        'reason', nullif(btrim(coalesce(p_reason, '')), '')
      )
    );
  end if;

  return jsonb_build_object(
    'order_id', p_order_id,
    'subtotal', v_subtotal,
    'total_amount', v_total,
    'payment_status', case
      when v_paid <= 0 then 'UNPAID'
      when v_paid < v_total then 'PARTIAL'
      else 'PAID'
    end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: hanya authenticated/service_role; anon tidak boleh memanggil RPC.
-- ---------------------------------------------------------------------------

revoke all on function private.assert_permission(text) from public;
revoke all on function private.write_audit(text, text, uuid, jsonb, jsonb) from public;
revoke all on function private.order_net_paid(uuid) from public;
revoke all on function private.payment_status_for_order(uuid) from public;
revoke all on function private.build_order_items(jsonb, numeric, numeric, boolean) from public;

revoke all on function public.generate_order_number(timestamptz) from public;
revoke all on function public.save_customer(uuid, text, text, text, text) from public;
revoke all on function public.set_customer_status(uuid, boolean) from public;
revoke all on function public.create_service(text, text, text, text, bigint, numeric, integer) from public;
revoke all on function public.update_service(uuid, text, text, text, text, bigint, numeric, integer, text) from public;
revoke all on function public.set_service_status(uuid, boolean) from public;
revoke all on function public.create_order(uuid, timestamptz, timestamptz, numeric, numeric, bigint, bigint, text, text, jsonb, text, text, text, text) from public;
revoke all on function public.update_order(uuid, uuid, timestamptz, numeric, numeric, bigint, bigint, text, text, jsonb, text) from public;
revoke all on function public.cancel_order(uuid, text) from public;
revoke all on function public.recalculate_order(uuid, text) from public;

grant execute on function public.generate_order_number(timestamptz) to authenticated, service_role;
grant execute on function public.save_customer(uuid, text, text, text, text) to authenticated, service_role;
grant execute on function public.set_customer_status(uuid, boolean) to authenticated, service_role;
grant execute on function public.create_service(text, text, text, text, bigint, numeric, integer) to authenticated, service_role;
grant execute on function public.update_service(uuid, text, text, text, text, bigint, numeric, integer, text) to authenticated, service_role;
grant execute on function public.set_service_status(uuid, boolean) to authenticated, service_role;
grant execute on function public.create_order(uuid, timestamptz, timestamptz, numeric, numeric, bigint, bigint, text, text, jsonb, text, text, text, text) to authenticated, service_role;
grant execute on function public.update_order(uuid, uuid, timestamptz, numeric, numeric, bigint, bigint, text, text, jsonb, text) to authenticated, service_role;
grant execute on function public.cancel_order(uuid, text) to authenticated, service_role;
grant execute on function public.recalculate_order(uuid, text) to authenticated, service_role;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- MIGRATION: 20261223000005_customer_stats.sql
-- <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

-- LaundryOS — agregat statistik pelanggan (Fase 2).
-- Total belanja = SUM(total_amount) order non-cancelled; total dibayar = net paid.

create or replace function public.get_customer_stats(p_customer_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total_orders bigint;
  v_total_spending bigint;
  v_total_paid bigint;
  v_last_order_at timestamptz;
begin
  perform private.assert_permission('customers.view');

  if not exists (select 1 from public.customers where id = p_customer_id) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pelanggan tidak ditemukan.';
  end if;

  select
    count(*)::bigint,
    coalesce(sum(o.total_amount), 0)::bigint,
    max(o.order_date)
  into v_total_orders, v_total_spending, v_last_order_at
  from public.orders o
  where o.customer_id = p_customer_id
    and o.order_status <> 'CANCELLED';

  select coalesce(sum(private.order_net_paid(o.id)), 0)::bigint
  into v_total_paid
  from public.orders o
  where o.customer_id = p_customer_id
    and o.order_status <> 'CANCELLED';

  return jsonb_build_object(
    'total_orders', v_total_orders,
    'total_spending', v_total_spending,
    'total_paid', v_total_paid,
    'last_order_at', v_last_order_at
  );
end;
$$;

revoke all on function public.get_customer_stats(uuid) from public;
grant execute on function public.get_customer_stats(uuid) to authenticated, service_role;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- MIGRATION: 20261223000006_phase3_workflow_qc_rpcs.sql
-- <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

-- LaundryOS — Fase 3 Laundry Operations
-- Workflow 9 tahap + koreksi owner, QR scan/rotate/revoke, QC + template, notifikasi.

-- ---------------------------------------------------------------------------
-- Helper internal
-- ---------------------------------------------------------------------------

create or replace function private.notify_users_with_permission(
  p_permission text,
  p_type text,
  p_title text,
  p_message text,
  p_entity_type text,
  p_entity_id uuid,
  p_exclude_user uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile record;
  v_count integer := 0;
begin
  for v_profile in
    select distinct p.id
    from public.profiles p
    join public.role_permissions rp on rp.role_id = p.role_id
    join public.permissions perm on perm.id = rp.permission_id
    where p.is_active
      and perm.code = p_permission
      and (p_exclude_user is null or p.id <> p_exclude_user)
  loop
    insert into public.notifications (
      recipient_id, type, title, message, entity_type, entity_id
    )
    values (
      v_profile.id, p_type, p_title, p_message, p_entity_type, p_entity_id
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

create or replace function private.assert_qc_passed(p_order_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.quality_checks qc
    where qc.order_id = p_order_id
      and qc.status = 'PASSED'
  ) then
    raise exception using errcode = 'P0001', message = 'QC_NOT_PASSED:Quality control harus lulus terlebih dahulu.';
  end if;
end;
$$;

-- Notifikasi pesanan baru melalui trigger agar tidak menduplikasi create_order.
create or replace function private.notify_new_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer text;
begin
  select name into v_customer from public.customers where id = new.customer_id;

  perform private.notify_users_with_permission(
    'workflow.view',
    'ORDER_RECEIVED',
    'Pesanan baru',
    'Pesanan ' || new.order_number || ' untuk ' || coalesce(v_customer, 'pelanggan') || ' telah dibuat.',
    'orders',
    new.id,
    new.received_by
  );

  return new;
end;
$$;

drop trigger if exists orders_notify_new on public.orders;
create trigger orders_notify_new
after insert on public.orders
for each row execute function private.notify_new_order();

-- ---------------------------------------------------------------------------
-- Workflow
-- ---------------------------------------------------------------------------

create or replace function public.transition_order_status(
  p_order_id uuid,
  p_new_status text,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_sequence constant text[] := array[
    'RECEIVED', 'SORTING', 'WASHING', 'DRYING', 'IRONING',
    'QUALITY_CONTROL', 'PACKAGING', 'READY_FOR_PICKUP', 'COMPLETED'
  ];
  v_from_idx integer;
  v_to_idx integer;
  v_has_per_kg boolean;
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_user_id uuid := auth.uid();
begin
  perform private.assert_permission('workflow.transition');

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pesanan tidak ditemukan.';
  end if;

  if v_order.order_status = 'CANCELLED' then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:Pesanan yang dibatalkan tidak dapat diproses.';
  end if;

  v_from_idx := array_position(v_sequence, v_order.order_status);
  v_to_idx := array_position(v_sequence, p_new_status);

  if v_from_idx is null or v_to_idx is null or v_to_idx <> v_from_idx + 1 then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:Perubahan status tidak sesuai urutan workflow.';
  end if;

  if v_order.order_status = 'RECEIVED' and p_new_status = 'SORTING' then
    select exists (
      select 1 from public.order_items
      where order_id = p_order_id and pricing_type_snapshot = 'PER_KG'
    ) into v_has_per_kg;

    if v_has_per_kg and (v_order.actual_weight is null or v_order.actual_weight <= 0) then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Berat aktual wajib diisi sebelum memulai sortir untuk pesanan kiloan.';
    end if;
  end if;

  if p_new_status in ('PACKAGING', 'READY_FOR_PICKUP', 'COMPLETED') then
    perform private.assert_qc_passed(p_order_id);
  end if;

  update public.orders
  set order_status = p_new_status
  where id = p_order_id;

  insert into public.order_status_histories (
    order_id, previous_status, new_status, changed_by, notes
  )
  values (
    p_order_id, v_order.order_status, p_new_status, v_user_id, v_notes
  );

  perform private.write_audit(
    'order.status.change',
    'orders',
    p_order_id,
    jsonb_build_object('order_status', v_order.order_status),
    jsonb_build_object('order_status', p_new_status, 'notes', v_notes)
  );

  if p_new_status = 'READY_FOR_PICKUP' then
    perform private.notify_users_with_permission(
      'workflow.view',
      'ORDER_READY_FOR_PICKUP',
      'Pesanan siap diambil',
      'Pesanan ' || v_order.order_number || ' siap diambil pelanggan.',
      'orders',
      p_order_id,
      v_user_id
    );
  end if;

  return jsonb_build_object(
    'order_id', p_order_id,
    'previous_status', v_order.order_status,
    'new_status', p_new_status
  );
end;
$$;

create or replace function public.correct_order_status(
  p_order_id uuid,
  p_new_status text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_valid_statuses constant text[] := array[
    'RECEIVED', 'SORTING', 'WASHING', 'DRYING', 'IRONING',
    'QUALITY_CONTROL', 'PACKAGING', 'READY_FOR_PICKUP', 'COMPLETED'
  ];
  v_user_id uuid := auth.uid();
begin
  perform private.assert_permission('workflow.correct');

  if v_reason = '' then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Alasan koreksi status wajib diisi.';
  end if;

  if p_new_status is null or not (p_new_status = any (v_valid_statuses)) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Status tujuan koreksi tidak valid.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pesanan tidak ditemukan.';
  end if;

  if v_order.order_status = 'CANCELLED' then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:Pesanan yang dibatalkan tidak dapat dikoreksi statusnya.';
  end if;

  if v_order.order_status = p_new_status then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Status tujuan sama dengan status saat ini.';
  end if;

  if p_new_status in ('PACKAGING', 'READY_FOR_PICKUP', 'COMPLETED') then
    perform private.assert_qc_passed(p_order_id);
  end if;

  update public.orders
  set order_status = p_new_status
  where id = p_order_id;

  insert into public.order_status_histories (
    order_id, previous_status, new_status, changed_by, notes
  )
  values (
    p_order_id,
    v_order.order_status,
    p_new_status,
    v_user_id,
    'Koreksi owner: ' || v_reason
  );

  perform private.write_audit(
    'order.status.correct',
    'orders',
    p_order_id,
    jsonb_build_object('order_status', v_order.order_status),
    jsonb_build_object(
      'order_status', p_new_status,
      'reason', v_reason
    )
  );

  return jsonb_build_object(
    'order_id', p_order_id,
    'previous_status', v_order.order_status,
    'new_status', p_new_status
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- QR: resolve, rotate, revoke
-- ---------------------------------------------------------------------------

create or replace function public.resolve_order_qr(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
begin
  perform private.assert_permission('qr.scan');

  if nullif(btrim(coalesce(p_token_hash, '')), '') is null then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:QR tidak valid atau sudah dicabut.';
  end if;

  select o.id, o.order_number, o.order_status
  into v_order
  from public.order_qr_codes q
  join public.orders o on o.id = q.order_id
  where q.token_hash = p_token_hash
    and q.revoked_at is null;

  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:QR tidak valid atau sudah dicabut.';
  end if;

  perform private.write_audit(
    'order.qr.scan',
    'orders',
    v_order.id,
    null,
    jsonb_build_object('order_number', v_order.order_number)
  );

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'order_status', v_order.order_status
  );
end;
$$;

create or replace function public.rotate_order_qr(
  p_order_id uuid,
  p_token_hash text,
  p_token_ciphertext text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_qr public.order_qr_codes%rowtype;
  v_now timestamptz := now();
begin
  perform private.assert_permission('orders.update');

  if nullif(btrim(coalesce(p_token_hash, '')), '') is null
     or nullif(btrim(coalesce(p_token_ciphertext, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Token QR wajib disiapkan.';
  end if;

  select * into v_qr from public.order_qr_codes where order_id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:QR pesanan tidak ditemukan.';
  end if;

  if v_qr.revoked_at is not null then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:QR yang sudah dicabut tidak dapat dirotasi.';
  end if;

  update public.order_qr_codes
  set token_hash = p_token_hash,
      token_ciphertext = p_token_ciphertext,
      generated_at = v_now
  where id = v_qr.id;

  perform private.write_audit(
    'order.qr.rotate',
    'orders',
    p_order_id,
    jsonb_build_object('generated_at', v_qr.generated_at),
    jsonb_build_object('generated_at', v_now)
  );

  return jsonb_build_object('order_id', p_order_id, 'generated_at', v_now);
end;
$$;

create or replace function public.revoke_order_qr(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_qr public.order_qr_codes%rowtype;
  v_now timestamptz := now();
begin
  perform private.assert_permission('orders.correct');

  select * into v_qr from public.order_qr_codes where order_id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:QR pesanan tidak ditemukan.';
  end if;

  if v_qr.revoked_at is not null then
    return jsonb_build_object('order_id', p_order_id, 'revoked_at', v_qr.revoked_at);
  end if;

  update public.order_qr_codes
  set revoked_at = v_now
  where id = v_qr.id;

  perform private.write_audit(
    'order.qr.revoke',
    'orders',
    p_order_id,
    null,
    jsonb_build_object('revoked_at', v_now)
  );

  return jsonb_build_object('order_id', p_order_id, 'revoked_at', v_now);
end;
$$;

-- ---------------------------------------------------------------------------
-- Quality Control
-- ---------------------------------------------------------------------------

create or replace function public.start_quality_check(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_check public.quality_checks%rowtype;
  v_existing boolean := false;
  v_template_id uuid;
  v_service_id uuid;
  v_item public.qc_template_items%rowtype;
begin
  perform private.assert_permission('qc.perform');

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pesanan tidak ditemukan.';
  end if;

  if v_order.order_status <> 'QUALITY_CONTROL' then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:QC hanya dapat dilakukan saat pesanan berada di tahap Quality control.';
  end if;

  select * into v_check from public.quality_checks where order_id = p_order_id for update;
  if found then
    v_existing := true;
    if v_check.status = 'PASSED' then
      raise exception using errcode = 'P0001', message = 'CONFLICT:Quality control untuk pesanan ini sudah lulus.';
    end if;
  end if;

  select oi.service_id
  into v_service_id
  from public.order_items oi
  where oi.order_id = p_order_id
    and oi.service_id is not null
  order by oi.id
  limit 1;

  select t.id
  into v_template_id
  from public.qc_templates t
  where t.is_active
    and (t.service_id = v_service_id or t.service_id is null)
  order by
    case when t.service_id = v_service_id then 0 else 1 end,
    t.created_at asc
  limit 1;

  if v_template_id is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Template QC aktif belum tersedia.';
  end if;

  if v_existing then
    delete from public.quality_check_items where quality_check_id = v_check.id;
    update public.quality_checks
    set inspector_id = auth.uid(),
        status = 'DRAFT',
        notes = null,
        inspected_at = null,
        damage_report = null,
        stain_report = null,
        photo_paths = '{}'
    where id = v_check.id
    returning * into v_check;
  else
    insert into public.quality_checks (order_id, inspector_id, status)
    values (p_order_id, auth.uid(), 'DRAFT')
    returning * into v_check;
  end if;

  for v_item in
    select *
    from public.qc_template_items
    where template_id = v_template_id
    order by sort_order, id
  loop
    insert into public.quality_check_items (
      quality_check_id, template_item_id, label_snapshot, is_required_snapshot
    )
    values (
      v_check.id, v_item.id, v_item.label, v_item.is_required
    );
  end loop;

  perform private.write_audit(
    'qc.start',
    'quality_checks',
    v_check.id,
    null,
    jsonb_build_object('order_id', p_order_id, 'template_id', v_template_id)
  );

  return jsonb_build_object(
    'id', v_check.id,
    'order_id', p_order_id,
    'status', 'DRAFT'
  );
end;
$$;

create or replace function public.submit_quality_check(
  p_check_id uuid,
  p_items jsonb,
  p_notes text,
  p_damage_report text,
  p_stain_report text,
  p_photo_paths text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_check public.quality_checks%rowtype;
  v_order public.orders%rowtype;
  v_item jsonb;
  v_item_id uuid;
  v_passed boolean;
  v_missing integer;
  v_failed integer;
  v_status text;
  v_old jsonb;
  v_photo_paths text[] := coalesce(p_photo_paths, '{}');
begin
  perform private.assert_permission('qc.perform');

  select * into v_check from public.quality_checks where id = p_check_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pemeriksaan QC tidak ditemukan.';
  end if;

  if v_check.status = 'PASSED' then
    raise exception using errcode = 'P0001', message = 'CONFLICT:Quality control yang sudah lulus tidak dapat diubah.';
  end if;

  select * into v_order from public.orders where id = v_check.order_id for update;
  if v_order.order_status <> 'QUALITY_CONTROL' then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:QC hanya dapat dilakukan saat pesanan berada di tahap Quality control.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Data item QC tidak valid.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if nullif(v_item->>'id', '') is null then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:ID item QC wajib diisi.';
    end if;

    v_item_id := (v_item->>'id')::uuid;
    v_passed := (v_item->>'is_passed')::boolean;

    update public.quality_check_items
    set is_passed = v_passed,
        notes = nullif(btrim(coalesce(v_item->>'notes', '')), '')
    where id = v_item_id
      and quality_check_id = p_check_id;

    if not found then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Item QC tidak sesuai dengan pemeriksaan.';
    end if;
  end loop;

  select
    count(*) filter (where is_required_snapshot and is_passed is null)::integer,
    count(*) filter (where is_required_snapshot and is_passed is false)::integer
  into v_missing, v_failed
  from public.quality_check_items
  where quality_check_id = p_check_id;

  if v_missing > 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Semua item wajib QC harus diperiksa.';
  end if;

  v_status := case when v_failed > 0 then 'FAILED' else 'PASSED' end;

  v_old := jsonb_build_object(
    'status', v_check.status,
    'notes', v_check.notes,
    'damage_report', v_check.damage_report,
    'stain_report', v_check.stain_report,
    'inspected_at', v_check.inspected_at
  );

  update public.quality_checks
  set status = v_status,
      notes = nullif(btrim(coalesce(p_notes, '')), ''),
      damage_report = nullif(btrim(coalesce(p_damage_report, '')), ''),
      stain_report = nullif(btrim(coalesce(p_stain_report, '')), ''),
      photo_paths = v_photo_paths,
      inspector_id = auth.uid(),
      inspected_at = now()
  where id = p_check_id;

  perform private.write_audit(
    'qc.submit',
    'quality_checks',
    p_check_id,
    v_old,
    jsonb_build_object(
      'status', v_status,
      'notes', nullif(btrim(coalesce(p_notes, '')), ''),
      'damage_report', nullif(btrim(coalesce(p_damage_report, '')), ''),
      'stain_report', nullif(btrim(coalesce(p_stain_report, '')), ''),
      'photo_paths', v_photo_paths
    )
  );

  if v_status = 'FAILED' and v_order.received_by <> auth.uid() then
    insert into public.notifications (
      recipient_id, type, title, message, entity_type, entity_id
    )
    values (
      v_order.received_by,
      'QC_FAILED',
      'Quality control gagal',
      'Pesanan ' || v_order.order_number || ' belum lolos quality control.',
      'orders',
      v_order.id
    );
  end if;

  return jsonb_build_object('id', p_check_id, 'status', v_status);
end;
$$;

create or replace function public.save_qc_template(
  p_template_id uuid,
  p_name text,
  p_service_id uuid,
  p_is_active boolean,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.qc_templates%rowtype;
  v_old jsonb;
  v_item jsonb;
  v_items jsonb;
  v_label text;
  v_order integer := 0;
  v_name text := btrim(coalesce(p_name, ''));
begin
  perform private.assert_permission('settings.manage');

  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nama template harus 2 sampai 120 karakter.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Template QC minimal memiliki satu item.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_label := btrim(coalesce(v_item->>'label', ''));
    if v_label = '' then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Label item QC tidak boleh kosong.';
    end if;
  end loop;

  if p_template_id is null then
    insert into public.qc_templates (name, service_id, is_active)
    values (v_name, p_service_id, coalesce(p_is_active, true))
    returning * into v_row;
  else
    select * into v_row from public.qc_templates where id = p_template_id for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'NOT_FOUND:Template QC tidak ditemukan.';
    end if;

    v_old := jsonb_build_object(
      'template', to_jsonb(v_row),
      'items', (
        select coalesce(jsonb_agg(to_jsonb(i) order by i.sort_order, i.id), '[]'::jsonb)
        from public.qc_template_items i
        where i.template_id = v_row.id
      )
    );

    update public.qc_templates
    set name = v_name,
        service_id = p_service_id,
        is_active = coalesce(p_is_active, v_row.is_active)
    where id = v_row.id
    returning * into v_row;

    delete from public.qc_template_items where template_id = v_row.id;
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into public.qc_template_items (
      template_id, label, is_required, sort_order
    )
    values (
      v_row.id,
      btrim(v_item->>'label'),
      coalesce((v_item->>'is_required')::boolean, true),
      coalesce((v_item->>'sort_order')::integer, v_order)
    );
    v_order := v_order + 1;
  end loop;

  v_items := (
    select coalesce(jsonb_agg(to_jsonb(i) order by i.sort_order, i.id), '[]'::jsonb)
    from public.qc_template_items i
    where i.template_id = v_row.id
  );

  perform private.write_audit(
    'qc.template.save',
    'qc_templates',
    v_row.id,
    v_old,
    jsonb_build_object('template', to_jsonb(v_row), 'items', v_items)
  );

  return jsonb_build_object(
    'id', v_row.id,
    'name', v_row.name,
    'service_id', v_row.service_id,
    'is_active', v_row.is_active,
    'items', v_items
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Pengingat jatuh tempo (notifikasi milik pengguna yang memanggil)
-- ---------------------------------------------------------------------------

create or replace function public.generate_order_reminders()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_due_soon integer := 0;
  v_overdue integer := 0;
  v_order record;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  perform private.assert_permission('notifications.view');

  for v_order in
    select o.id, o.order_number, o.due_date
    from public.orders o
    where o.order_status not in ('COMPLETED', 'CANCELLED')
      and o.due_date is not null
      and o.due_date < now() + interval '24 hours'
  loop
    if v_order.due_date < now() then
      if not exists (
        select 1 from public.notifications n
        where n.recipient_id = auth.uid()
          and n.type = 'ORDER_OVERDUE'
          and n.entity_type = 'orders'
          and n.entity_id = v_order.id
          and (n.created_at at time zone 'Asia/Jakarta')::date = v_today
      ) then
        insert into public.notifications (
          recipient_id, type, title, message, entity_type, entity_id
        )
        values (
          auth.uid(),
          'ORDER_OVERDUE',
          'Pesanan terlambat',
          'Pesanan ' || v_order.order_number || ' sudah melewati jatuh tempo.',
          'orders',
          v_order.id
        );
        v_overdue := v_overdue + 1;
      end if;
    else
      if not exists (
        select 1 from public.notifications n
        where n.recipient_id = auth.uid()
          and n.type = 'ORDER_DUE_SOON'
          and n.entity_type = 'orders'
          and n.entity_id = v_order.id
          and (n.created_at at time zone 'Asia/Jakarta')::date = v_today
      ) then
        insert into public.notifications (
          recipient_id, type, title, message, entity_type, entity_id
        )
        values (
          auth.uid(),
          'ORDER_DUE_SOON',
          'Pesanan mendekati jatuh tempo',
          'Pesanan ' || v_order.order_number || ' jatuh tempo dalam 24 jam.',
          'orders',
          v_order.id
        );
        v_due_soon := v_due_soon + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object('due_soon', v_due_soon, 'overdue', v_overdue);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on function public.transition_order_status(uuid, text, text) from public;
revoke all on function public.correct_order_status(uuid, text, text) from public;
revoke all on function public.resolve_order_qr(text) from public;
revoke all on function public.rotate_order_qr(uuid, text, text) from public;
revoke all on function public.revoke_order_qr(uuid) from public;
revoke all on function public.start_quality_check(uuid) from public;
revoke all on function public.submit_quality_check(uuid, jsonb, text, text, text, text[]) from public;
revoke all on function public.save_qc_template(uuid, text, uuid, boolean, jsonb) from public;
revoke all on function public.generate_order_reminders() from public;

grant execute on function public.transition_order_status(uuid, text, text) to authenticated, service_role;
grant execute on function public.correct_order_status(uuid, text, text) to authenticated, service_role;
grant execute on function public.resolve_order_qr(text) to authenticated, service_role;
grant execute on function public.rotate_order_qr(uuid, text, text) to authenticated, service_role;
grant execute on function public.revoke_order_qr(uuid) to authenticated, service_role;
grant execute on function public.start_quality_check(uuid) to authenticated, service_role;
grant execute on function public.submit_quality_check(uuid, jsonb, text, text, text, text[]) to authenticated, service_role;
grant execute on function public.save_qc_template(uuid, text, uuid, boolean, jsonb) to authenticated, service_role;
grant execute on function public.generate_order_reminders() to authenticated, service_role;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- MIGRATION: 20261223000007_phase4_finance_inventory_rpcs.sql
-- <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

-- LaundryOS — Fase 4 Financial Management
-- Pembayaran (create/verify/reject/reverse), pengeluaran, inventaris (master + transaksi stok).

-- ---------------------------------------------------------------------------
-- Penyesuaian constraint ledger stok: ADJUSTMENT menyimpan quantity signed
-- ---------------------------------------------------------------------------

alter table public.inventory_transactions
  drop constraint if exists inventory_transactions_quantity_positive;

alter table public.inventory_transactions
  add constraint inventory_transactions_quantity_nonzero check (quantity <> 0);

alter table public.inventory_transactions
  add constraint inventory_transactions_adjustment_notes check (
    transaction_type <> 'ADJUSTMENT'
    or (notes is not null and btrim(notes) <> '')
  );

-- Stok negatif dikendalikan RPC berdasarkan setting inventory.allow_negative_stock,
-- sehingga constraint non-negatif statis diganti validasi transaksi + kebijakan OWNER.
alter table public.inventory_items
  drop constraint if exists inventory_items_current_stock_non_negative;

-- ---------------------------------------------------------------------------
-- Helper status pembayaran (lengkap dengan REFUNDED dan total 0)
-- ---------------------------------------------------------------------------

create or replace function private.payment_status_for_order(p_order_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_paid bigint;
  v_gross bigint;
  v_reversed bigint;
begin
  select total_amount into v_total from public.orders where id = p_order_id;
  v_paid := private.order_net_paid(p_order_id);

  select coalesce(sum(p.amount), 0)
  into v_gross
  from public.payments p
  where p.order_id = p_order_id
    and p.verification_status = 'VERIFIED';

  select coalesce(sum(r.amount), 0)
  into v_reversed
  from public.payment_reversals r
  join public.payments p on p.id = r.payment_id
  where p.order_id = p_order_id
    and p.verification_status = 'VERIFIED';

  if coalesce(v_total, 0) = 0 then
    return 'PAID';
  end if;
  if v_paid <= 0 and v_reversed > 0 and v_gross > 0 then
    return 'REFUNDED';
  end if;
  if v_paid <= 0 then
    return 'UNPAID';
  end if;
  if v_paid < v_total then
    return 'PARTIAL';
  end if;
  return 'PAID';
end;
$$;

-- ---------------------------------------------------------------------------
-- Nomor pembayaran harian
-- ---------------------------------------------------------------------------

create or replace function public.generate_payment_number(p_date timestamptz default now())
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_next integer;
begin
  perform private.assert_permission('payments.manage');

  v_prefix := 'PAY-' || to_char(coalesce(p_date, now()) at time zone 'Asia/Jakarta', 'YYYYMMDD') || '-';

  perform pg_advisory_xact_lock(hashtext('payment_number:' || v_prefix));

  select coalesce(
    max(
      nullif(
        regexp_replace(
          substr(p.payment_number, length(v_prefix) + 1),
          '[^0-9].*$',
          ''
        ),
        ''
      )::integer
    ),
    0
  ) + 1
  into v_next
  from public.payments p
  where left(p.payment_number, length(v_prefix)) = v_prefix;

  return v_prefix || lpad(v_next::text, 4, '0');
end;
$$;

-- ---------------------------------------------------------------------------
-- Pembayaran
-- ---------------------------------------------------------------------------

create or replace function public.create_payment(
  p_order_id uuid,
  p_payment_method text,
  p_amount bigint,
  p_reference_number text,
  p_notes text,
  p_idempotency_key text,
  p_request_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.idempotency_keys%rowtype;
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_method text := upper(btrim(coalesce(p_payment_method, '')));
  v_reference text := nullif(btrim(coalesce(p_reference_number, '')), '');
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_net bigint;
  v_pending bigint;
  v_is_cash boolean;
  v_status text;
  v_net_after bigint;
  v_payment_number text;
  v_response jsonb;
begin
  perform private.assert_permission('payments.manage');

  if nullif(btrim(coalesce(p_idempotency_key, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Idempotency-Key wajib diisi.';
  end if;
  if length(p_idempotency_key) > 200 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Idempotency-Key terlalu panjang.';
  end if;
  if p_request_hash is null or btrim(p_request_hash) = '' then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Request hash wajib diisi.';
  end if;

  select * into v_existing
  from public.idempotency_keys
  where user_id = v_user_id
    and endpoint = '/payments'
    and key = p_idempotency_key
  for update;

  if found then
    if v_existing.request_hash = p_request_hash then
      return v_existing.response_body;
    end if;
    raise exception using errcode = 'P0001', message = 'CONFLICT:Idempotency-Key sudah dipakai untuk data berbeda.';
  end if;

  if v_method not in ('CASH', 'QRIS', 'BANK_TRANSFER') then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Metode pembayaran tidak valid.';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nominal pembayaran harus lebih dari 0.';
  end if;

  if v_method in ('QRIS', 'BANK_TRANSFER') and v_reference is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nomor referensi wajib untuk pembayaran digital.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pesanan tidak ditemukan.';
  end if;
  if v_order.order_status = 'CANCELLED' then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:Pesanan yang dibatalkan tidak dapat dibayar.';
  end if;

  v_net := private.order_net_paid(p_order_id);
  select coalesce(sum(p.amount), 0)
  into v_pending
  from public.payments p
  where p.order_id = p_order_id
    and p.verification_status = 'PENDING';

  if v_net + v_pending + p_amount > coalesce(v_order.total_amount, 0) then
    raise exception using errcode = 'P0001', message = 'OVERPAYMENT:Total pembayaran melebihi tagihan pesanan.';
  end if;

  v_is_cash := v_method = 'CASH';
  v_payment_number := public.generate_payment_number(now());

  insert into public.payments (
    order_id, payment_number, payment_method, amount, reference_number,
    verification_status, received_at, verified_by, notes
  )
  values (
    p_order_id,
    v_payment_number,
    v_method,
    p_amount,
    v_reference,
    case when v_is_cash then 'VERIFIED' else 'PENDING' end,
    case when v_is_cash then now() else null end,
    case when v_is_cash then v_user_id else null end,
    v_notes
  )
  returning * into v_payment;

  v_status := private.payment_status_for_order(p_order_id);
  update public.orders set payment_status = v_status where id = p_order_id;

  perform private.write_audit(
    'payment.create',
    'payments',
    v_payment.id,
    null,
    jsonb_build_object(
      'order_id', p_order_id,
      'payment_number', v_payment.payment_number,
      'payment_method', v_payment.payment_method,
      'amount', v_payment.amount,
      'verification_status', v_payment.verification_status,
      'has_reference', v_reference is not null
    )
  );

  if not v_is_cash then
    perform private.notify_users_with_permission(
      'payments.verify',
      'PAYMENT_PENDING',
      'Pembayaran menunggu verifikasi',
      'Pembayaran ' || v_payment.payment_number || ' untuk pesanan ' || v_order.order_number || ' menunggu verifikasi.',
      'payments',
      v_payment.id,
      v_user_id
    );
  end if;

  v_net_after := private.order_net_paid(p_order_id);
  v_response := jsonb_build_object(
    'payment_id', v_payment.id,
    'payment_number', v_payment.payment_number,
    'verification_status', v_payment.verification_status,
    'payment_status', v_status,
    'net_paid', v_net_after
  );

  insert into public.idempotency_keys (
    key, user_id, endpoint, request_hash, response_status, response_body, expires_at
  )
  values (
    p_idempotency_key,
    v_user_id,
    '/payments',
    p_request_hash,
    201,
    v_response,
    now() + interval '24 hours'
  );

  return v_response;
end;
$$;

create or replace function public.verify_payment(p_payment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_net bigint;
  v_status text;
begin
  perform private.assert_permission('payments.verify');

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pembayaran tidak ditemukan.';
  end if;
  if v_payment.verification_status <> 'PENDING' then
    raise exception using errcode = 'P0001', message = 'PAYMENT_NOT_EDITABLE:Hanya pembayaran menunggu verifikasi yang dapat diverifikasi.';
  end if;

  select * into v_order from public.orders where id = v_payment.order_id for update;
  if v_order.order_status = 'CANCELLED' then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:Pesanan yang dibatalkan tidak dapat diverifikasi pembayarannya.';
  end if;

  v_net := private.order_net_paid(v_payment.order_id);
  if v_net + v_payment.amount > coalesce(v_order.total_amount, 0) then
    raise exception using errcode = 'P0001', message = 'OVERPAYMENT:Total pembayaran melebihi tagihan pesanan.';
  end if;

  update public.payments
  set verification_status = 'VERIFIED',
      verified_by = auth.uid(),
      received_at = now()
  where id = p_payment_id;

  v_status := private.payment_status_for_order(v_payment.order_id);
  update public.orders set payment_status = v_status where id = v_payment.order_id;

  perform private.write_audit(
    'payment.verify',
    'payments',
    p_payment_id,
    jsonb_build_object('verification_status', 'PENDING'),
    jsonb_build_object(
      'verification_status', 'VERIFIED',
      'amount', v_payment.amount,
      'payment_status', v_status
    )
  );

  perform private.notify_users_with_permission(
    'payments.view',
    'PAYMENT_VERIFIED',
    'Pembayaran terverifikasi',
    'Pembayaran ' || v_payment.payment_number || ' untuk pesanan ' || v_order.order_number || ' telah terverifikasi.',
    'payments',
    p_payment_id,
    auth.uid()
  );

  return jsonb_build_object(
    'payment_id', p_payment_id,
    'payment_number', v_payment.payment_number,
    'verification_status', 'VERIFIED',
    'payment_status', v_status,
    'net_paid', private.order_net_paid(v_payment.order_id)
  );
end;
$$;

create or replace function public.reject_payment(
  p_payment_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_status text;
  v_notes text;
begin
  perform private.assert_permission('payments.verify');

  if v_reason = '' then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Alasan penolakan wajib diisi.';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pembayaran tidak ditemukan.';
  end if;
  if v_payment.verification_status <> 'PENDING' then
    raise exception using errcode = 'P0001', message = 'PAYMENT_NOT_EDITABLE:Hanya pembayaran menunggu verifikasi yang dapat ditolak.';
  end if;

  select * into v_order from public.orders where id = v_payment.order_id for update;
  v_notes := concat_ws(' | ', nullif(btrim(coalesce(v_payment.notes, '')), ''), 'Ditolak: ' || v_reason);

  update public.payments
  set verification_status = 'REJECTED',
      notes = v_notes
  where id = p_payment_id;

  v_status := private.payment_status_for_order(v_payment.order_id);
  update public.orders set payment_status = v_status where id = v_payment.order_id;

  perform private.write_audit(
    'payment.reject',
    'payments',
    p_payment_id,
    jsonb_build_object('verification_status', 'PENDING'),
    jsonb_build_object('verification_status', 'REJECTED', 'reason', v_reason)
  );

  if v_order.received_by <> auth.uid() then
    insert into public.notifications (
      recipient_id, type, title, message, entity_type, entity_id
    )
    values (
      v_order.received_by,
      'PAYMENT_UNPAID',
      'Pembayaran ditolak',
      'Pembayaran ' || v_payment.payment_number || ' untuk pesanan ' || v_order.order_number || ' ditolak.',
      'orders',
      v_order.id
    );
  end if;

  return jsonb_build_object(
    'payment_id', p_payment_id,
    'payment_number', v_payment.payment_number,
    'verification_status', 'REJECTED',
    'payment_status', v_status
  );
end;
$$;

create or replace function public.reverse_payment(
  p_payment_id uuid,
  p_amount bigint,
  p_reason text,
  p_idempotency_key text,
  p_request_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.idempotency_keys%rowtype;
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_reversed bigint;
  v_remaining bigint;
  v_reversal_id uuid;
  v_status text;
  v_old_net bigint;
  v_net_after bigint;
  v_response jsonb;
begin
  perform private.assert_permission('payments.reverse');

  if nullif(btrim(coalesce(p_idempotency_key, '')), '') is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Idempotency-Key wajib diisi.';
  end if;
  if length(p_idempotency_key) > 200 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Idempotency-Key terlalu panjang.';
  end if;
  if p_request_hash is null or btrim(p_request_hash) = '' then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Request hash wajib diisi.';
  end if;

  select * into v_existing
  from public.idempotency_keys
  where user_id = v_user_id
    and endpoint = '/payments/reverse'
    and key = p_idempotency_key
  for update;

  if found then
    if v_existing.request_hash = p_request_hash then
      return v_existing.response_body;
    end if;
    raise exception using errcode = 'P0001', message = 'CONFLICT:Idempotency-Key sudah dipakai untuk data berbeda.';
  end if;

  if v_reason = '' then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Alasan reversal wajib diisi.';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nominal reversal harus lebih dari 0.';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pembayaran tidak ditemukan.';
  end if;
  if v_payment.verification_status <> 'VERIFIED' then
    raise exception using errcode = 'P0001', message = 'PAYMENT_NOT_EDITABLE:Hanya pembayaran terverifikasi yang dapat dibalik.';
  end if;

  select * into v_order from public.orders where id = v_payment.order_id for update;

  select coalesce(sum(r.amount), 0)
  into v_reversed
  from public.payment_reversals r
  where r.payment_id = p_payment_id;

  v_remaining := v_payment.amount - v_reversed;
  if p_amount > v_remaining then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nominal reversal melebihi sisa pembayaran yang dapat dibalik.';
  end if;

  v_old_net := private.order_net_paid(v_payment.order_id);

  insert into public.payment_reversals (payment_id, amount, reason, processed_by)
  values (p_payment_id, p_amount, v_reason, v_user_id)
  returning id into v_reversal_id;

  v_status := private.payment_status_for_order(v_payment.order_id);
  update public.orders set payment_status = v_status where id = v_payment.order_id;
  v_net_after := private.order_net_paid(v_payment.order_id);

  perform private.write_audit(
    'payment.reverse',
    'payments',
    p_payment_id,
    jsonb_build_object('payment_status', v_order.payment_status, 'net_paid', v_old_net),
    jsonb_build_object(
      'reversal_id', v_reversal_id,
      'amount', p_amount,
      'reason', v_reason,
      'payment_status', v_status,
      'net_paid', v_net_after
    )
  );

  perform private.notify_users_with_permission(
    'payments.manage',
    'PAYMENT_UNPAID',
    'Pembayaran dibalik',
    'Reversal ' || p_amount::text || ' pada pembayaran ' || v_payment.payment_number || ' untuk pesanan ' || v_order.order_number || '.',
    'orders',
    v_order.id,
    v_user_id
  );

  v_response := jsonb_build_object(
    'reversal_id', v_reversal_id,
    'payment_id', p_payment_id,
    'payment_number', v_payment.payment_number,
    'amount', p_amount,
    'payment_status', v_status,
    'net_paid', v_net_after
  );

  insert into public.idempotency_keys (
    key, user_id, endpoint, request_hash, response_status, response_body, expires_at
  )
  values (
    p_idempotency_key,
    v_user_id,
    '/payments/reverse',
    p_request_hash,
    201,
    v_response,
    now() + interval '24 hours'
  );

  return v_response;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pengeluaran
-- ---------------------------------------------------------------------------

create or replace function public.save_expense(
  p_expense_id uuid,
  p_category_id uuid,
  p_amount bigint,
  p_description text,
  p_expense_date date,
  p_payment_method text,
  p_idempotency_key text default null,
  p_request_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.idempotency_keys%rowtype;
  v_row public.expenses%rowtype;
  v_old public.expenses%rowtype;
  v_category public.expense_categories%rowtype;
  v_description text := btrim(coalesce(p_description, ''));
  v_method text := nullif(upper(btrim(coalesce(p_payment_method, ''))), '');
  v_key text := nullif(btrim(coalesce(p_idempotency_key, '')), '');
  v_response jsonb;
begin
  if p_expense_id is null then
    perform private.assert_permission('expenses.create');
  else
    perform private.assert_permission('expenses.manage');
  end if;

  if v_key is not null then
    if p_request_hash is null or btrim(p_request_hash) = '' then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Request hash wajib diisi.';
    end if;
    select * into v_existing
    from public.idempotency_keys
    where user_id = v_user_id
      and endpoint = '/expenses'
      and key = v_key
    for update;
    if found then
      if v_existing.request_hash = p_request_hash then
        return v_existing.response_body;
      end if;
      raise exception using errcode = 'P0001', message = 'CONFLICT:Idempotency-Key sudah dipakai untuk data berbeda.';
    end if;
  end if;

  select * into v_category from public.expense_categories where id = p_category_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Kategori pengeluaran tidak ditemukan.';
  end if;
  if not v_category.is_active then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Kategori pengeluaran nonaktif.';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nominal pengeluaran harus lebih dari 0.';
  end if;
  if v_description = '' or length(v_description) > 500 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Deskripsi pengeluaran wajib diisi (maksimal 500 karakter).';
  end if;
  if p_expense_date is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Tanggal pengeluaran wajib diisi.';
  end if;
  if v_method is not null and v_method not in ('CASH', 'QRIS', 'BANK_TRANSFER') then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Metode pembayaran tidak valid.';
  end if;

  if p_expense_id is null then
    insert into public.expenses (
      category_id, amount, description, expense_date, payment_method, created_by
    )
    values (
      p_category_id, p_amount, v_description, p_expense_date, v_method, v_user_id
    )
    returning * into v_row;

    perform private.write_audit(
      'expense.create',
      'expenses',
      v_row.id,
      null,
      jsonb_build_object(
        'category_id', v_row.category_id,
        'amount', v_row.amount,
        'description', v_row.description,
        'expense_date', v_row.expense_date,
        'payment_method', v_row.payment_method,
        'status', v_row.status
      )
    );
  else
    select * into v_old from public.expenses where id = p_expense_id for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pengeluaran tidak ditemukan.';
    end if;
    if v_old.status = 'CANCELLED' then
      raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:Pengeluaran yang dibatalkan tidak dapat diubah.';
    end if;

    update public.expenses
    set category_id = p_category_id,
        amount = p_amount,
        description = v_description,
        expense_date = p_expense_date,
        payment_method = v_method
    where id = p_expense_id
    returning * into v_row;

    perform private.write_audit(
      'expense.update',
      'expenses',
      v_row.id,
      jsonb_build_object(
        'category_id', v_old.category_id,
        'amount', v_old.amount,
        'description', v_old.description,
        'expense_date', v_old.expense_date,
        'payment_method', v_old.payment_method
      ),
      jsonb_build_object(
        'category_id', v_row.category_id,
        'amount', v_row.amount,
        'description', v_row.description,
        'expense_date', v_row.expense_date,
        'payment_method', v_row.payment_method
      )
    );
  end if;

  v_response := jsonb_build_object(
    'id', v_row.id,
    'category_id', v_row.category_id,
    'amount', v_row.amount,
    'description', v_row.description,
    'expense_date', v_row.expense_date,
    'payment_method', v_row.payment_method,
    'status', v_row.status,
    'created_by', v_row.created_by,
    'created_at', v_row.created_at
  );

  if p_expense_id is null and v_key is not null then
    insert into public.idempotency_keys (
      key, user_id, endpoint, request_hash, response_status, response_body, expires_at
    )
    values (
      v_key, v_user_id, '/expenses', p_request_hash, 201, v_response, now() + interval '24 hours'
    );
  end if;

  return v_response;
end;
$$;

create or replace function public.cancel_expense(
  p_expense_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.expenses%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform private.assert_permission('expenses.manage');

  if v_reason = '' then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Alasan pembatalan wajib diisi.';
  end if;

  select * into v_row from public.expenses where id = p_expense_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pengeluaran tidak ditemukan.';
  end if;
  if v_row.status = 'CANCELLED' then
    raise exception using errcode = 'P0001', message = 'CONFLICT:Pengeluaran sudah dibatalkan.';
  end if;

  update public.expenses
  set status = 'CANCELLED',
      cancelled_at = now(),
      cancelled_by = auth.uid(),
      cancellation_reason = v_reason
  where id = p_expense_id
  returning * into v_row;

  perform private.write_audit(
    'expense.cancel',
    'expenses',
    v_row.id,
    jsonb_build_object('status', 'ACTIVE'),
    jsonb_build_object('status', 'CANCELLED', 'cancellation_reason', v_reason)
  );

  perform private.notify_users_with_permission(
    'expenses.view',
    'EXPENSE_CANCELLED',
    'Pengeluaran dibatalkan',
    'Pengeluaran ' || v_row.description || ' dibatalkan.',
    'expenses',
    v_row.id,
    auth.uid()
  );

  return jsonb_build_object(
    'id', v_row.id,
    'status', v_row.status,
    'cancelled_at', v_row.cancelled_at,
    'cancellation_reason', v_row.cancellation_reason
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Inventaris: master
-- ---------------------------------------------------------------------------

create or replace function public.save_inventory_category(
  p_category_id uuid,
  p_name text,
  p_description text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_row public.inventory_categories%rowtype;
  v_old public.inventory_categories%rowtype;
  v_duplicate uuid;
begin
  perform private.assert_permission('inventory.manage');

  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nama kategori harus 2 sampai 120 karakter.';
  end if;

  select id into v_duplicate
  from public.inventory_categories
  where lower(name) = lower(v_name)
    and (p_category_id is null or id <> p_category_id);
  if v_duplicate is not null then
    raise exception using errcode = 'P0001', message = 'CONFLICT:Nama kategori inventaris sudah ada.';
  end if;

  if p_category_id is null then
    insert into public.inventory_categories (name, description)
    values (v_name, nullif(btrim(coalesce(p_description, '')), ''))
    returning * into v_row;
    perform private.write_audit('inventory_category.create', 'inventory_categories', v_row.id, null, to_jsonb(v_row));
  else
    select * into v_old from public.inventory_categories where id = p_category_id for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'NOT_FOUND:Kategori inventaris tidak ditemukan.';
    end if;
    update public.inventory_categories
    set name = v_name,
        description = nullif(btrim(coalesce(p_description, '')), '')
    where id = p_category_id
    returning * into v_row;
    perform private.write_audit('inventory_category.update', 'inventory_categories', v_row.id, to_jsonb(v_old), to_jsonb(v_row));
  end if;

  return to_jsonb(v_row);
end;
$$;

create or replace function public.save_supplier(
  p_supplier_id uuid,
  p_name text,
  p_phone text,
  p_address text,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_row public.suppliers%rowtype;
  v_old public.suppliers%rowtype;
begin
  perform private.assert_permission('inventory.manage');

  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nama supplier harus 2 sampai 120 karakter.';
  end if;
  if v_phone is not null and length(v_phone) > 30 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nomor telepon maksimal 30 karakter.';
  end if;

  if p_supplier_id is null then
    insert into public.suppliers (name, phone, address, notes)
    values (v_name, v_phone, v_address, v_notes)
    returning * into v_row;
    perform private.write_audit('supplier.create', 'suppliers', v_row.id, null, to_jsonb(v_row));
  else
    select * into v_old from public.suppliers where id = p_supplier_id for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'NOT_FOUND:Supplier tidak ditemukan.';
    end if;
    update public.suppliers
    set name = v_name, phone = v_phone, address = v_address, notes = v_notes
    where id = p_supplier_id
    returning * into v_row;
    perform private.write_audit('supplier.update', 'suppliers', v_row.id, to_jsonb(v_old), to_jsonb(v_row));
  end if;

  return to_jsonb(v_row);
end;
$$;

create or replace function public.save_inventory_item(
  p_item_id uuid,
  p_category_id uuid,
  p_supplier_id uuid,
  p_name text,
  p_sku text,
  p_unit text,
  p_minimum_stock numeric,
  p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_sku text := nullif(btrim(coalesce(p_sku, '')), '');
  v_unit text := btrim(coalesce(p_unit, ''));
  v_min numeric := coalesce(p_minimum_stock, 0);
  v_row public.inventory_items%rowtype;
  v_old public.inventory_items%rowtype;
  v_duplicate uuid;
begin
  perform private.assert_permission('inventory.manage');

  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Nama item harus 2 sampai 120 karakter.';
  end if;
  if v_unit = '' or length(v_unit) > 30 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Satuan item wajib diisi (maksimal 30 karakter).';
  end if;
  if v_min < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Stok minimum tidak boleh negatif.';
  end if;
  if v_sku is not null and length(v_sku) > 60 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:SKU maksimal 60 karakter.';
  end if;

  if p_category_id is not null and not exists (
    select 1 from public.inventory_categories where id = p_category_id
  ) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Kategori inventaris tidak ditemukan.';
  end if;
  if p_supplier_id is not null and not exists (
    select 1 from public.suppliers where id = p_supplier_id
  ) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Supplier tidak ditemukan.';
  end if;

  if v_sku is not null then
    select id into v_duplicate
    from public.inventory_items
    where sku = v_sku
      and (p_item_id is null or id <> p_item_id);
    if v_duplicate is not null then
      raise exception using errcode = 'P0001', message = 'CONFLICT:SKU sudah dipakai item lain.';
    end if;
  end if;

  if p_item_id is null then
    insert into public.inventory_items (
      category_id, supplier_id, name, sku, unit, minimum_stock, is_active
    )
    values (
      p_category_id, p_supplier_id, v_name, v_sku, v_unit, v_min, coalesce(p_is_active, true)
    )
    returning * into v_row;

    perform private.write_audit(
      'inventory_item.create',
      'inventory_items',
      v_row.id,
      null,
      jsonb_build_object(
        'name', v_row.name,
        'sku', v_row.sku,
        'unit', v_row.unit,
        'minimum_stock', v_row.minimum_stock,
        'is_active', v_row.is_active
      )
    );
  else
    select * into v_old from public.inventory_items where id = p_item_id for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'NOT_FOUND:Item inventaris tidak ditemukan.';
    end if;

    update public.inventory_items
    set category_id = p_category_id,
        supplier_id = p_supplier_id,
        name = v_name,
        sku = v_sku,
        unit = v_unit,
        minimum_stock = v_min,
        is_active = coalesce(p_is_active, v_old.is_active)
    where id = p_item_id
    returning * into v_row;

    perform private.write_audit(
      'inventory_item.update',
      'inventory_items',
      v_row.id,
      jsonb_build_object(
        'name', v_old.name,
        'sku', v_old.sku,
        'unit', v_old.unit,
        'minimum_stock', v_old.minimum_stock,
        'category_id', v_old.category_id,
        'supplier_id', v_old.supplier_id,
        'is_active', v_old.is_active
      ),
      jsonb_build_object(
        'name', v_row.name,
        'sku', v_row.sku,
        'unit', v_row.unit,
        'minimum_stock', v_row.minimum_stock,
        'category_id', v_row.category_id,
        'supplier_id', v_row.supplier_id,
        'is_active', v_row.is_active
      )
    );
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'category_id', v_row.category_id,
    'supplier_id', v_row.supplier_id,
    'name', v_row.name,
    'sku', v_row.sku,
    'unit', v_row.unit,
    'current_stock', v_row.current_stock,
    'minimum_stock', v_row.minimum_stock,
    'average_purchase_price', v_row.average_purchase_price,
    'is_active', v_row.is_active,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Inventaris: transaksi stok + average cost + low stock
-- ---------------------------------------------------------------------------

create or replace function private.notify_low_stock(
  p_item_id uuid,
  p_item_name text,
  p_stock numeric,
  p_minimum numeric,
  p_actor uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile record;
  v_count integer := 0;
begin
  for v_profile in
    select distinct p.id
    from public.profiles p
    join public.role_permissions rp on rp.role_id = p.role_id
    join public.permissions perm on perm.id = rp.permission_id
    where p.is_active
      and perm.code = 'inventory.view'
      and (p_actor is null or p.id <> p_actor)
  loop
    if not exists (
      select 1
      from public.notifications n
      where n.recipient_id = v_profile.id
        and n.type = 'LOW_STOCK'
        and n.entity_type = 'inventory_items'
        and n.entity_id = p_item_id
        and not n.is_read
        and n.created_at > now() - interval '24 hours'
    ) then
      insert into public.notifications (
        recipient_id, type, title, message, entity_type, entity_id
      )
      values (
        v_profile.id,
        'LOW_STOCK',
        'Stok minimum',
        'Stok ' || p_item_name || ' tersisa ' || p_stock::text || ' (minimum ' || p_minimum::text || ').',
        'inventory_items',
        p_item_id
      );
      v_count := v_count + 1;
    end if;
  end loop;

  return v_count;
end;
$$;

create or replace function public.record_inventory_transaction(
  p_item_id uuid,
  p_transaction_type text,
  p_quantity numeric,
  p_unit_cost bigint,
  p_reference_type text,
  p_reference_id uuid,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.inventory_items%rowtype;
  v_type text := upper(btrim(coalesce(p_transaction_type, '')));
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_ref_type text := nullif(btrim(coalesce(p_reference_type, '')), '');
  v_qty_abs numeric;
  v_delta numeric;
  v_stored_qty numeric;
  v_unit_cost bigint := p_unit_cost;
  v_old_stock numeric;
  v_old_avg bigint;
  v_new_stock numeric;
  v_new_avg bigint;
  v_allow_negative boolean := false;
  v_order public.orders%rowtype;
  v_tx_id uuid;
  v_is_low_stock boolean;
  v_notified integer := 0;
begin
  perform private.assert_permission('inventory.manage');

  if v_type not in ('STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT', 'PURCHASE', 'USAGE', 'WASTE') then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Tipe transaksi stok tidak valid.';
  end if;

  if p_quantity is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Jumlah transaksi wajib diisi.';
  end if;
  if v_type = 'ADJUSTMENT' then
    if p_quantity = 0 then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Penyesuaian stok tidak boleh 0.';
    end if;
    if v_notes is null then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Catatan alasan wajib untuk penyesuaian stok.';
    end if;
  elsif p_quantity <= 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Jumlah transaksi harus lebih dari 0.';
  end if;

  if p_unit_cost is not null and p_unit_cost < 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Biaya satuan tidak boleh negatif.';
  end if;
  if v_type = 'PURCHASE' and p_unit_cost is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Biaya satuan wajib untuk pembelian.';
  end if;

  if v_ref_type is not null then
    if v_ref_type <> 'order' then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Tipe referensi transaksi tidak didukung.';
    end if;
    if p_reference_id is null then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:ID referensi wajib diisi.';
    end if;
    select * into v_order from public.orders where id = p_reference_id;
    if not found then
      raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pesanan referensi tidak ditemukan.';
    end if;
    if v_order.order_status = 'CANCELLED' then
      raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Pesanan referensi sudah dibatalkan.';
    end if;
  elsif p_reference_id is not null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Tipe referensi wajib diisi bila ID referensi diberikan.';
  end if;

  select * into v_item from public.inventory_items where id = p_item_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Item inventaris tidak ditemukan.';
  end if;
  if not v_item.is_active then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Item inventaris nonaktif.';
  end if;

  v_old_stock := v_item.current_stock;
  v_old_avg := v_item.average_purchase_price;

  if v_type = 'ADJUSTMENT' then
    v_delta := p_quantity;
    v_stored_qty := p_quantity;
  else
    v_qty_abs := abs(p_quantity);
    if v_type in ('STOCK_IN', 'PURCHASE') then
      v_delta := v_qty_abs;
    else
      v_delta := -v_qty_abs;
    end if;
    v_stored_qty := v_qty_abs;
  end if;

  v_new_stock := v_old_stock + v_delta;

  select coalesce(
    (
      select (s.setting_value #>> '{}')::boolean
      from public.business_settings s
      where s.setting_key = 'inventory.allow_negative_stock'
    ),
    false
  )
  into v_allow_negative;

  if v_new_stock < 0 and not v_allow_negative then
    raise exception using errcode = 'P0001', message = 'NEGATIVE_STOCK:Stok tidak boleh negatif.';
  end if;

  if v_type in ('USAGE', 'WASTE') and v_unit_cost is null then
    v_unit_cost := v_old_avg;
  end if;

  v_new_avg := v_old_avg;
  if v_type in ('STOCK_IN', 'PURCHASE') and v_unit_cost is not null then
    if v_old_stock <= 0 then
      v_new_avg := v_unit_cost;
    else
      v_new_avg := round(
        (v_old_stock * v_old_avg + v_qty_abs * v_unit_cost)
        / (v_old_stock + v_qty_abs)
      )::bigint;
    end if;
  end if;

  update public.inventory_items
  set current_stock = v_new_stock,
      average_purchase_price = v_new_avg
  where id = p_item_id;

  insert into public.inventory_transactions (
    inventory_item_id, transaction_type, quantity, unit_cost,
    reference_type, reference_id, notes, created_by
  )
  values (
    p_item_id,
    v_type,
    v_stored_qty,
    v_unit_cost,
    v_ref_type,
    case when v_ref_type = 'order' then p_reference_id else null end,
    v_notes,
    auth.uid()
  )
  returning id into v_tx_id;

  perform private.write_audit(
    'inventory.transaction.create',
    'inventory_items',
    p_item_id,
    jsonb_build_object('current_stock', v_old_stock, 'average_purchase_price', v_old_avg),
    jsonb_build_object(
      'transaction_id', v_tx_id,
      'transaction_type', v_type,
      'quantity', v_stored_qty,
      'unit_cost', v_unit_cost,
      'current_stock', v_new_stock,
      'average_purchase_price', v_new_avg,
      'reference_type', v_ref_type,
      'reference_id', case when v_ref_type = 'order' then p_reference_id else null end,
      'negative_stock_allowed', v_new_stock < 0
    )
  );

  v_is_low_stock := v_item.is_active and v_new_stock <= v_item.minimum_stock;
  if v_is_low_stock then
    v_notified := private.notify_low_stock(
      p_item_id, v_item.name, v_new_stock, v_item.minimum_stock, auth.uid()
    );
  end if;

  return jsonb_build_object(
    'transaction_id', v_tx_id,
    'inventory_item_id', p_item_id,
    'transaction_type', v_type,
    'quantity', v_stored_qty,
    'unit_cost', v_unit_cost,
    'current_stock', v_new_stock,
    'average_purchase_price', v_new_avg,
    'is_low_stock', v_is_low_stock,
    'notified_count', v_notified
  );
end;
$$;

create or replace function public.set_inventory_negative_policy(p_allow boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.business_settings%rowtype;
  v_old jsonb;
begin
  perform private.assert_permission('settings.manage');

  select * into v_row
  from public.business_settings
  where setting_key = 'inventory.allow_negative_stock'
  for update;

  if not found then
    insert into public.business_settings (setting_key, setting_value, updated_by)
    values ('inventory.allow_negative_stock', to_jsonb(coalesce(p_allow, false)), auth.uid())
    returning * into v_row;
    v_old := null;
  else
    v_old := jsonb_build_object('setting_value', v_row.setting_value);
    update public.business_settings
    set setting_value = to_jsonb(coalesce(p_allow, false)),
        updated_by = auth.uid()
    where id = v_row.id
    returning * into v_row;
  end if;

  perform private.write_audit(
    'settings.update',
    'business_settings',
    v_row.id,
    v_old,
    jsonb_build_object('setting_key', v_row.setting_key, 'setting_value', v_row.setting_value)
  );

  return jsonb_build_object(
    'setting_key', v_row.setting_key,
    'setting_value', v_row.setting_value
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on function public.generate_payment_number(timestamptz) from public;
revoke all on function public.create_payment(uuid, text, bigint, text, text, text, text) from public;
revoke all on function public.verify_payment(uuid) from public;
revoke all on function public.reject_payment(uuid, text) from public;
revoke all on function public.reverse_payment(uuid, bigint, text, text, text) from public;
revoke all on function public.save_expense(uuid, uuid, bigint, text, date, text, text, text) from public;
revoke all on function public.cancel_expense(uuid, text) from public;
revoke all on function public.save_inventory_category(uuid, text, text) from public;
revoke all on function public.save_supplier(uuid, text, text, text, text) from public;
revoke all on function public.save_inventory_item(uuid, uuid, uuid, text, text, text, numeric, boolean) from public;
revoke all on function public.record_inventory_transaction(uuid, text, numeric, bigint, text, uuid, text) from public;
revoke all on function public.set_inventory_negative_policy(boolean) from public;
revoke all on function private.notify_low_stock(uuid, text, numeric, numeric, uuid) from public;
revoke all on function private.payment_status_for_order(uuid) from public;

grant execute on function public.generate_payment_number(timestamptz) to authenticated, service_role;
grant execute on function public.create_payment(uuid, text, bigint, text, text, text, text) to authenticated, service_role;
grant execute on function public.verify_payment(uuid) to authenticated, service_role;
grant execute on function public.reject_payment(uuid, text) to authenticated, service_role;
grant execute on function public.reverse_payment(uuid, bigint, text, text, text) to authenticated, service_role;
grant execute on function public.save_expense(uuid, uuid, bigint, text, date, text, text, text) to authenticated, service_role;
grant execute on function public.cancel_expense(uuid, text) to authenticated, service_role;
grant execute on function public.save_inventory_category(uuid, text, text) to authenticated, service_role;
grant execute on function public.save_supplier(uuid, text, text, text, text) to authenticated, service_role;
grant execute on function public.save_inventory_item(uuid, uuid, uuid, text, text, text, numeric, boolean) to authenticated, service_role;
grant execute on function public.record_inventory_transaction(uuid, text, numeric, bigint, text, uuid, text) to authenticated, service_role;
grant execute on function public.set_inventory_negative_policy(boolean) to authenticated, service_role;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- MIGRATION: 20261223000008_phase5_reporting_rpcs.sql
-- <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

-- LaundryOS — Fase 5 Reporting
-- Agregasi dashboard & laporan (satu definisi metrik), audit ekspor.
-- Semua batas hari/bulan memakai Asia/Jakarta dan rentang UTC half-open.

-- ---------------------------------------------------------------------------
-- Helper periode & metrik
-- ---------------------------------------------------------------------------

create or replace function private.jakarta_day_start(p_date date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select (p_date::timestamp at time zone 'Asia/Jakarta')
$$;

create or replace function private.assert_report_range(
  p_start date,
  p_end date,
  p_max_days integer default 366
)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_start is null or p_end is null then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Periode laporan wajib diisi.';
  end if;
  if p_start > p_end then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Tanggal mulai tidak boleh melebihi tanggal akhir.';
  end if;
  if (p_end - p_start) + 1 > coalesce(p_max_days, 366) then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Rentang laporan maksimal 366 hari.';
  end if;
end;
$$;

create or replace function private.revenue_between(p_start_ts timestamptz, p_end_ts timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(o.total_amount), 0)::bigint
  from public.orders o
  where o.order_status <> 'CANCELLED'
    and o.order_date >= p_start_ts
    and o.order_date < p_end_ts;
$$;

create or replace function private.cash_received_between(p_start_ts timestamptz, p_end_ts timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select (
    coalesce((
      select sum(p.amount)
      from public.payments p
      where p.verification_status = 'VERIFIED'
        and p.received_at >= p_start_ts
        and p.received_at < p_end_ts
    ), 0)
    - coalesce((
      select sum(r.amount)
      from public.payment_reversals r
      join public.payments p on p.id = r.payment_id
      where p.verification_status = 'VERIFIED'
        and r.processed_at >= p_start_ts
        and r.processed_at < p_end_ts
    ), 0)
  )::bigint;
$$;

create or replace function private.expenses_between(p_start_date date, p_end_date date)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(e.amount), 0)::bigint
  from public.expenses e
  where e.status = 'ACTIVE'
    and e.expense_date >= p_start_date
    and e.expense_date <= p_end_date;
$$;

create or replace function private.receivables_as_of(p_end_ts timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(greatest(o.total_amount - pay.net_paid, 0)), 0)::bigint
  from public.orders o
  cross join lateral (
    select (
      coalesce((
        select sum(p.amount)
        from public.payments p
        where p.order_id = o.id
          and p.verification_status = 'VERIFIED'
          and p.received_at is not null
          and p.received_at <= p_end_ts
      ), 0)
      - coalesce((
        select sum(r.amount)
        from public.payment_reversals r
        join public.payments p on p.id = r.payment_id
        where p.order_id = o.id
          and p.verification_status = 'VERIFIED'
          and r.processed_at <= p_end_ts
      ), 0)
    )::bigint as net_paid
  ) pay
  where o.order_status <> 'CANCELLED'
    and o.order_date < p_end_ts;
$$;

create or replace function private.inventory_usage_cost_between(
  p_start_ts timestamptz,
  p_end_ts timestamptz
)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(round(sum(t.quantity * coalesce(t.unit_cost, 0))), 0)::bigint
  from public.inventory_transactions t
  where t.transaction_type in ('USAGE', 'WASTE')
    and t.created_at >= p_start_ts
    and t.created_at < p_end_ts;
$$;

-- ---------------------------------------------------------------------------
-- Dashboard
-- ---------------------------------------------------------------------------

create or replace function public.get_dashboard_summary(p_date date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_start timestamptz;
  v_end timestamptz;
  v_financial boolean;
  v_total_today integer;
  v_new_today integer;
  v_revenue_today bigint;
  v_in_progress integer;
  v_ready integer;
  v_overdue integer;
  v_cash_today bigint;
  v_receivables bigint;
  v_expenses_today bigint;
  v_net_profit bigint;
begin
  perform private.assert_permission('dashboard.view');

  v_today := coalesce(p_date, (now() at time zone 'Asia/Jakarta')::date);
  v_start := private.jakarta_day_start(v_today);
  v_end := private.jakarta_day_start(v_today + 1);
  v_financial := private.has_permission('dashboard.financial.view');

  select
    count(*)::int,
    count(*) filter (where o.order_status = 'RECEIVED')::int,
    coalesce(sum(o.total_amount) filter (where o.order_status <> 'CANCELLED'), 0)::bigint
  into v_total_today, v_new_today, v_revenue_today
  from public.orders o
  where o.order_date >= v_start
    and o.order_date < v_end;

  select
    count(*) filter (
      where o.order_status in ('SORTING', 'WASHING', 'DRYING', 'IRONING', 'QUALITY_CONTROL', 'PACKAGING')
    )::int,
    count(*) filter (where o.order_status = 'READY_FOR_PICKUP')::int,
    count(*) filter (
      where o.order_status not in ('COMPLETED', 'CANCELLED')
        and o.due_date is not null
        and o.due_date < now()
    )::int
  into v_in_progress, v_ready, v_overdue
  from public.orders o;

  if v_financial then
    v_cash_today := private.cash_received_between(v_start, v_end);
    v_receivables := private.receivables_as_of(v_end);
    v_expenses_today := private.expenses_between(v_today, v_today);
    v_net_profit := v_revenue_today - v_expenses_today;
  end if;

  return jsonb_build_object(
    'date', v_today,
    'include_financial', v_financial,
    'total_orders_today', v_total_today,
    'new_orders', v_new_today,
    'in_progress_orders', v_in_progress,
    'ready_for_pickup_orders', v_ready,
    'overdue_orders', v_overdue,
    'revenue_today', case when v_financial then to_jsonb(v_revenue_today) else 'null'::jsonb end,
    'cash_received_today', case when v_financial then to_jsonb(v_cash_today) else 'null'::jsonb end,
    'receivables', case when v_financial then to_jsonb(v_receivables) else 'null'::jsonb end,
    'expenses_today', case when v_financial then to_jsonb(v_expenses_today) else 'null'::jsonb end,
    'net_profit_estimate', case when v_financial then to_jsonb(v_net_profit) else 'null'::jsonb end
  );
end;
$$;

create or replace function public.get_dashboard_trend(p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_financial boolean;
  v_series jsonb;
begin
  perform private.assert_permission('dashboard.view');
  perform private.assert_report_range(p_start, p_end, 366);
  v_financial := private.has_permission('dashboard.financial.view');

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', d.day,
        'order_count', coalesce(o.cnt, 0),
        'revenue', case when v_financial then to_jsonb(coalesce(o.rev, 0)) else 'null'::jsonb end
      )
      order by d.day
    ),
    '[]'::jsonb
  )
  into v_series
  from (
    select
      gs::date as day,
      private.jakarta_day_start(gs::date) as start_ts,
      private.jakarta_day_start((gs::date + 1)) as end_ts
    from generate_series(p_start, p_end, interval '1 day') gs
  ) d
  left join lateral (
    select
      count(*)::int as cnt,
      coalesce(sum(o.total_amount) filter (where o.order_status <> 'CANCELLED'), 0)::bigint as rev
    from public.orders o
    where o.order_date >= d.start_ts
      and o.order_date < d.end_ts
  ) o on true;

  return jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'include_financial', v_financial,
    'series', v_series
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Laporan keuangan (OWNER)
-- ---------------------------------------------------------------------------

create or replace function public.report_revenue(p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_revenue bigint;
  v_cash bigint;
  v_receivables bigint;
  v_expenses bigint;
  v_usage_cost bigint;
  v_daily jsonb;
begin
  perform private.assert_permission('reports.financial.view');
  perform private.assert_report_range(p_start, p_end, 366);

  v_start_ts := private.jakarta_day_start(p_start);
  v_end_ts := private.jakarta_day_start(p_end + 1);

  v_revenue := private.revenue_between(v_start_ts, v_end_ts);
  v_cash := private.cash_received_between(v_start_ts, v_end_ts);
  v_receivables := private.receivables_as_of(v_end_ts);
  v_expenses := private.expenses_between(p_start, p_end);
  v_usage_cost := private.inventory_usage_cost_between(v_start_ts, v_end_ts);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', d.day,
        'revenue', coalesce(r.rev, 0),
        'cash_received', coalesce(c.cash, 0),
        'expenses', coalesce(e.total, 0)
      )
      order by d.day
    ),
    '[]'::jsonb
  )
  into v_daily
  from (
    select gs::date as day
    from generate_series(p_start, p_end, interval '1 day') gs
  ) d
  left join lateral (
    select private.revenue_between(
      private.jakarta_day_start(d.day),
      private.jakarta_day_start(d.day + 1)
    ) as rev
  ) r on true
  left join lateral (
    select private.cash_received_between(
      private.jakarta_day_start(d.day),
      private.jakarta_day_start(d.day + 1)
    ) as cash
  ) c on true
  left join lateral (
    select private.expenses_between(d.day, d.day) as total
  ) e on true;

  return jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'revenue', v_revenue,
    'cash_received', v_cash,
    'outstanding_receivables', v_receivables,
    'expenses', v_expenses,
    'inventory_usage_cost', v_usage_cost,
    'gross_profit_estimate', v_revenue - v_usage_cost,
    'net_profit_estimate', v_revenue - v_expenses,
    'daily', v_daily
  );
end;
$$;

create or replace function public.report_payments(p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_verified_amount bigint;
  v_verified_count integer;
  v_pending_amount bigint;
  v_pending_count integer;
  v_rejected_amount bigint;
  v_rejected_count integer;
  v_reversal_amount bigint;
  v_reversal_count integer;
  v_cash bigint;
  v_by_method jsonb;
  v_daily jsonb;
begin
  perform private.assert_permission('reports.financial.view');
  perform private.assert_report_range(p_start, p_end, 366);

  v_start_ts := private.jakarta_day_start(p_start);
  v_end_ts := private.jakarta_day_start(p_end + 1);

  select
    coalesce(sum(p.amount) filter (where p.verification_status = 'VERIFIED'), 0)::bigint,
    count(*) filter (where p.verification_status = 'VERIFIED')::int,
    coalesce(sum(p.amount) filter (where p.verification_status = 'PENDING'), 0)::bigint,
    count(*) filter (where p.verification_status = 'PENDING')::int,
    coalesce(sum(p.amount) filter (where p.verification_status = 'REJECTED'), 0)::bigint,
    count(*) filter (where p.verification_status = 'REJECTED')::int
  into
    v_verified_amount, v_verified_count,
    v_pending_amount, v_pending_count,
    v_rejected_amount, v_rejected_count
  from public.payments p
  where (p.verification_status = 'VERIFIED' and p.received_at >= v_start_ts and p.received_at < v_end_ts)
     or (p.verification_status in ('PENDING', 'REJECTED') and p.created_at >= v_start_ts and p.created_at < v_end_ts);

  select
    coalesce(sum(r.amount), 0)::bigint,
    count(*)::int
  into v_reversal_amount, v_reversal_count
  from public.payment_reversals r
  join public.payments p on p.id = r.payment_id
  where p.verification_status = 'VERIFIED'
    and r.processed_at >= v_start_ts
    and r.processed_at < v_end_ts;

  v_cash := private.cash_received_between(v_start_ts, v_end_ts);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'payment_method', m.payment_method,
        'verified_amount', coalesce(v.amount, 0),
        'verified_count', coalesce(v.cnt, 0),
        'pending_amount', coalesce(pd.amount, 0),
        'pending_count', coalesce(pd.cnt, 0),
        'rejected_amount', coalesce(rj.amount, 0),
        'rejected_count', coalesce(rj.cnt, 0)
      )
      order by m.payment_method
    ),
    '[]'::jsonb
  )
  into v_by_method
  from (
    select unnest(array['CASH', 'QRIS', 'BANK_TRANSFER']) as payment_method
  ) m
  left join lateral (
    select sum(p.amount)::bigint as amount, count(*)::int as cnt
    from public.payments p
    where p.payment_method = m.payment_method
      and p.verification_status = 'VERIFIED'
      and p.received_at >= v_start_ts
      and p.received_at < v_end_ts
  ) v on true
  left join lateral (
    select sum(p.amount)::bigint as amount, count(*)::int as cnt
    from public.payments p
    where p.payment_method = m.payment_method
      and p.verification_status = 'PENDING'
      and p.created_at >= v_start_ts
      and p.created_at < v_end_ts
  ) pd on true
  left join lateral (
    select sum(p.amount)::bigint as amount, count(*)::int as cnt
    from public.payments p
    where p.payment_method = m.payment_method
      and p.verification_status = 'REJECTED'
      and p.created_at >= v_start_ts
      and p.created_at < v_end_ts
  ) rj on true;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', d.day,
        'verified_amount', coalesce(v.amount, 0),
        'reversal_amount', coalesce(r.amount, 0),
        'cash_received', coalesce(v.amount, 0) - coalesce(r.amount, 0)
      )
      order by d.day
    ),
    '[]'::jsonb
  )
  into v_daily
  from (
    select gs::date as day
    from generate_series(p_start, p_end, interval '1 day') gs
  ) d
  left join lateral (
    select coalesce(sum(p.amount), 0)::bigint as amount
    from public.payments p
    where p.verification_status = 'VERIFIED'
      and p.received_at >= private.jakarta_day_start(d.day)
      and p.received_at < private.jakarta_day_start(d.day + 1)
  ) v on true
  left join lateral (
    select coalesce(sum(rv.amount), 0)::bigint as amount
    from public.payment_reversals rv
    join public.payments p on p.id = rv.payment_id
    where p.verification_status = 'VERIFIED'
      and rv.processed_at >= private.jakarta_day_start(d.day)
      and rv.processed_at < private.jakarta_day_start(d.day + 1)
  ) r on true;

  return jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'verified_amount', v_verified_amount,
    'verified_count', v_verified_count,
    'pending_amount', v_pending_amount,
    'pending_count', v_pending_count,
    'rejected_amount', v_rejected_amount,
    'rejected_count', v_rejected_count,
    'reversal_amount', v_reversal_amount,
    'reversal_count', v_reversal_count,
    'cash_received', v_cash,
    'by_method', v_by_method,
    'daily', v_daily
  );
end;
$$;

create or replace function public.report_expenses(p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_count integer;
  v_by_category jsonb;
  v_daily jsonb;
begin
  perform private.assert_permission('reports.financial.view');
  perform private.assert_report_range(p_start, p_end, 366);

  select coalesce(sum(e.amount), 0)::bigint, count(*)::int
  into v_total, v_count
  from public.expenses e
  where e.status = 'ACTIVE'
    and e.expense_date >= p_start
    and e.expense_date <= p_end;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'category_id', c.category_id,
        'category_name', c.name,
        'total_amount', c.total_amount,
        'count', c.cnt
      )
      order by c.total_amount desc, c.name
    ),
    '[]'::jsonb
  )
  into v_by_category
  from (
    select e.category_id, ec.name, sum(e.amount)::bigint as total_amount, count(*)::int as cnt
    from public.expenses e
    join public.expense_categories ec on ec.id = e.category_id
    where e.status = 'ACTIVE'
      and e.expense_date >= p_start
      and e.expense_date <= p_end
    group by e.category_id, ec.name
  ) c;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', d.day,
        'total_amount', coalesce(e.total, 0)
      )
      order by d.day
    ),
    '[]'::jsonb
  )
  into v_daily
  from (
    select gs::date as day
    from generate_series(p_start, p_end, interval '1 day') gs
  ) d
  left join lateral (
    select coalesce(sum(ex.amount), 0)::bigint as total
    from public.expenses ex
    where ex.status = 'ACTIVE'
      and ex.expense_date = d.day
  ) e on true;

  return jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'total_expenses', v_total,
    'expense_count', v_count,
    'by_category', v_by_category,
    'daily', v_daily
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Laporan operasional (OWNER & ADMIN)
-- ---------------------------------------------------------------------------

create or replace function public.report_orders(
  p_start date,
  p_end date,
  p_status text default null,
  p_payment_status text default null,
  p_service_id uuid default null,
  p_employee_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_financial boolean;
  v_total integer;
  v_revenue bigint;
  v_by_status jsonb;
  v_by_payment_status jsonb;
  v_daily jsonb;
begin
  perform private.assert_permission('reports.operational.view');
  perform private.assert_report_range(p_start, p_end, 366);

  if p_status is not null and p_status not in (
    'RECEIVED', 'SORTING', 'WASHING', 'DRYING', 'IRONING',
    'QUALITY_CONTROL', 'PACKAGING', 'READY_FOR_PICKUP', 'COMPLETED', 'CANCELLED'
  ) then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Status pesanan tidak valid.';
  end if;
  if p_payment_status is not null and p_payment_status not in ('UNPAID', 'PARTIAL', 'PAID', 'REFUNDED') then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Status pembayaran tidak valid.';
  end if;

  v_start_ts := private.jakarta_day_start(p_start);
  v_end_ts := private.jakarta_day_start(p_end + 1);
  v_financial := private.has_permission('reports.financial.view');

  with filtered as (
    select o.id, o.order_status, o.payment_status, o.total_amount, o.order_date
    from public.orders o
    where o.order_date >= v_start_ts
      and o.order_date < v_end_ts
      and (p_status is null or o.order_status = p_status)
      and (p_payment_status is null or o.payment_status = p_payment_status)
      and (p_employee_id is null or o.received_by = p_employee_id)
      and (
        p_service_id is null
        or exists (
          select 1 from public.order_items oi
          where oi.order_id = o.id and oi.service_id = p_service_id
        )
      )
  )
  select
    count(*)::int,
    coalesce(sum(total_amount) filter (where order_status <> 'CANCELLED'), 0)::bigint
  into v_total, v_revenue
  from filtered;

  with filtered as (
    select o.id, o.order_status, o.payment_status, o.total_amount, o.order_date
    from public.orders o
    where o.order_date >= v_start_ts
      and o.order_date < v_end_ts
      and (p_status is null or o.order_status = p_status)
      and (p_payment_status is null or o.payment_status = p_payment_status)
      and (p_employee_id is null or o.received_by = p_employee_id)
      and (
        p_service_id is null
        or exists (
          select 1 from public.order_items oi
          where oi.order_id = o.id and oi.service_id = p_service_id
        )
      )
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'status', s.order_status,
        'count', s.cnt,
        'total_amount', case when v_financial then to_jsonb(s.total_amount) else 'null'::jsonb end
      )
      order by s.order_status
    ),
    '[]'::jsonb
  )
  into v_by_status
  from (
    select f.order_status, count(*)::int as cnt, coalesce(sum(f.total_amount), 0)::bigint as total_amount
    from filtered f
    group by f.order_status
  ) s;

  with filtered as (
    select o.id, o.order_status, o.payment_status, o.total_amount, o.order_date
    from public.orders o
    where o.order_date >= v_start_ts
      and o.order_date < v_end_ts
      and (p_status is null or o.order_status = p_status)
      and (p_payment_status is null or o.payment_status = p_payment_status)
      and (p_employee_id is null or o.received_by = p_employee_id)
      and (
        p_service_id is null
        or exists (
          select 1 from public.order_items oi
          where oi.order_id = o.id and oi.service_id = p_service_id
        )
      )
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'payment_status', s.payment_status,
        'count', s.cnt,
        'total_amount', case when v_financial then to_jsonb(s.total_amount) else 'null'::jsonb end
      )
      order by s.payment_status
    ),
    '[]'::jsonb
  )
  into v_by_payment_status
  from (
    select f.payment_status, count(*)::int as cnt, coalesce(sum(f.total_amount), 0)::bigint as total_amount
    from filtered f
    group by f.payment_status
  ) s;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', d.day,
        'order_count', coalesce(o.cnt, 0),
        'revenue', case when v_financial then to_jsonb(coalesce(o.rev, 0)) else 'null'::jsonb end
      )
      order by d.day
    ),
    '[]'::jsonb
  )
  into v_daily
  from (
    select gs::date as day
    from generate_series(p_start, p_end, interval '1 day') gs
  ) d
  left join lateral (
    select
      count(*)::int as cnt,
      coalesce(sum(o.total_amount) filter (where o.order_status <> 'CANCELLED'), 0)::bigint as rev
    from public.orders o
    where o.order_date >= private.jakarta_day_start(d.day)
      and o.order_date < private.jakarta_day_start(d.day + 1)
      and (p_status is null or o.order_status = p_status)
      and (p_payment_status is null or o.payment_status = p_payment_status)
      and (p_employee_id is null or o.received_by = p_employee_id)
      and (
        p_service_id is null
        or exists (
          select 1 from public.order_items oi
          where oi.order_id = o.id and oi.service_id = p_service_id
        )
      )
  ) o on true;

  return jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'include_financial', v_financial,
    'filters', jsonb_build_object(
      'status', p_status,
      'payment_status', p_payment_status,
      'service_id', p_service_id,
      'employee_id', p_employee_id
    ),
    'total_orders', v_total,
    'revenue', case when v_financial then to_jsonb(v_revenue) else 'null'::jsonb end,
    'by_status', v_by_status,
    'by_payment_status', v_by_payment_status,
    'daily', v_daily
  );
end;
$$;

create or replace function public.report_inventory(p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_financial boolean;
  v_total_items integer;
  v_low_stock integer;
  v_value bigint;
  v_usage_cost bigint;
  v_movements jsonb;
  v_low_stock_items jsonb;
begin
  perform private.assert_permission('reports.operational.view');
  perform private.assert_report_range(p_start, p_end, 366);

  v_start_ts := private.jakarta_day_start(p_start);
  v_end_ts := private.jakarta_day_start(p_end + 1);
  v_financial := private.has_permission('reports.financial.view');

  select
    count(*) filter (where i.is_active)::int,
    count(*) filter (where i.is_active and i.current_stock <= i.minimum_stock)::int,
    coalesce(round(sum(i.current_stock * i.average_purchase_price) filter (where i.is_active)), 0)::bigint
  into v_total_items, v_low_stock, v_value
  from public.inventory_items i;

  v_usage_cost := private.inventory_usage_cost_between(v_start_ts, v_end_ts);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'transaction_type', m.transaction_type,
        'count', m.cnt,
        'quantity', m.quantity,
        'total_cost', case when v_financial then to_jsonb(m.total_cost) else 'null'::jsonb end
      )
      order by m.transaction_type
    ),
    '[]'::jsonb
  )
  into v_movements
  from (
    select
      t.transaction_type,
      count(*)::int as cnt,
      coalesce(sum(t.quantity), 0) as quantity,
      coalesce(round(sum(t.quantity * coalesce(t.unit_cost, 0))), 0)::bigint as total_cost
    from public.inventory_transactions t
    where t.created_at >= v_start_ts
      and t.created_at < v_end_ts
    group by t.transaction_type
  ) m;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', i.id,
        'name', i.name,
        'unit', i.unit,
        'current_stock', i.current_stock,
        'minimum_stock', i.minimum_stock
      )
      order by i.name
    ),
    '[]'::jsonb
  )
  into v_low_stock_items
  from public.inventory_items i
  where i.is_active
    and i.current_stock <= i.minimum_stock;

  return jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'include_financial', v_financial,
    'total_items', v_total_items,
    'low_stock_count', v_low_stock,
    'inventory_value', case when v_financial then to_jsonb(v_value) else 'null'::jsonb end,
    'usage_cost', case when v_financial then to_jsonb(v_usage_cost) else 'null'::jsonb end,
    'movements', v_movements,
    'low_stock', v_low_stock_items
  );
end;
$$;

create or replace function public.report_services(p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_financial boolean;
  v_rows jsonb;
begin
  perform private.assert_permission('reports.operational.view');
  perform private.assert_report_range(p_start, p_end, 366);

  v_start_ts := private.jakarta_day_start(p_start);
  v_end_ts := private.jakarta_day_start(p_end + 1);
  v_financial := private.has_permission('reports.financial.view');

  with agg as (
    select
      oi.service_name_snapshot,
      oi.pricing_type_snapshot,
      count(*)::int as item_count,
      count(distinct o.id)::int as order_count,
      sum(oi.quantity) as total_quantity,
      coalesce(sum(oi.subtotal), 0)::bigint as revenue
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where o.order_status <> 'CANCELLED'
      and o.order_date >= v_start_ts
      and o.order_date < v_end_ts
    group by oi.service_name_snapshot, oi.pricing_type_snapshot
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'service_name', a.service_name_snapshot,
        'pricing_type', a.pricing_type_snapshot,
        'item_count', a.item_count,
        'order_count', a.order_count,
        'total_quantity', a.total_quantity,
        'revenue', case when v_financial then to_jsonb(a.revenue) else 'null'::jsonb end
      )
      order by case when v_financial then a.revenue else a.item_count::bigint end desc, a.service_name_snapshot
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select * from agg order by case when v_financial then revenue else item_count::bigint end desc, service_name_snapshot limit 50
  ) a;

  return jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'include_financial', v_financial,
    'rows', v_rows
  );
end;
$$;

create or replace function public.report_customers(p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_financial boolean;
  v_rows jsonb;
begin
  perform private.assert_permission('reports.operational.view');
  perform private.assert_report_range(p_start, p_end, 366);

  v_start_ts := private.jakarta_day_start(p_start);
  v_end_ts := private.jakarta_day_start(p_end + 1);
  v_financial := private.has_permission('reports.financial.view');

  with base as (
    select o.id, o.customer_id, o.total_amount, o.order_date
    from public.orders o
    where o.order_status <> 'CANCELLED'
      and o.order_date >= v_start_ts
      and o.order_date < v_end_ts
  ),
  cust as (
    select
      b.customer_id,
      count(*)::int as order_count,
      coalesce(sum(b.total_amount), 0)::bigint as total_spending,
      max(b.order_date) as last_order_at
    from base b
    group by b.customer_id
  ),
  paid_rows as (
    select
      b.customer_id,
      (
        coalesce((
          select sum(p.amount)
          from public.payments p
          where p.order_id = b.id
            and p.verification_status = 'VERIFIED'
            and p.received_at <= v_end_ts
        ), 0)
        - coalesce((
          select sum(r.amount)
          from public.payment_reversals r
          join public.payments p on p.id = r.payment_id
          where p.order_id = b.id
            and p.verification_status = 'VERIFIED'
            and r.processed_at <= v_end_ts
        ), 0)
      )::bigint as net_paid
    from base b
  ),
  paid_cust as (
    select customer_id, coalesce(sum(net_paid), 0)::bigint as total_paid
    from paid_rows
    group by customer_id
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'customer_id', x.customer_id,
        'customer_name', x.customer_name,
        'order_count', x.order_count,
        'total_spending', case when v_financial then to_jsonb(x.total_spending) else 'null'::jsonb end,
        'total_paid', case when v_financial then to_jsonb(x.total_paid) else 'null'::jsonb end,
        'last_order_at', x.last_order_at
      )
      order by case when v_financial then x.total_spending else x.order_count::bigint end desc, x.customer_name
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select
      c.id as customer_id,
      c.name as customer_name,
      cu.order_count,
      cu.total_spending,
      coalesce(pc.total_paid, 0)::bigint as total_paid,
      cu.last_order_at
    from cust cu
    join public.customers c on c.id = cu.customer_id
    left join paid_cust pc on pc.customer_id = cu.customer_id
    order by case when v_financial then cu.total_spending else cu.order_count::bigint end desc, c.name
    limit 50
  ) x;

  return jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'include_financial', v_financial,
    'rows', v_rows
  );
end;
$$;

create or replace function public.report_employees(p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_rows jsonb;
begin
  perform private.assert_permission('reports.operational.view');
  perform private.assert_report_range(p_start, p_end, 366);

  v_start_ts := private.jakarta_day_start(p_start);
  v_end_ts := private.jakarta_day_start(p_end + 1);

  with orders_received as (
    select o.received_by as id, count(*)::int as cnt
    from public.orders o
    where o.order_date >= v_start_ts and o.order_date < v_end_ts
    group by o.received_by
  ),
  status_changes as (
    select h.changed_by as id, count(*)::int as cnt
    from public.order_status_histories h
    where h.changed_at >= v_start_ts and h.changed_at < v_end_ts
    group by h.changed_by
  ),
  qc_submissions as (
    select q.inspector_id as id, count(*)::int as cnt
    from public.quality_checks q
    where q.inspected_at >= v_start_ts and q.inspected_at < v_end_ts
    group by q.inspector_id
  ),
  payments_verified as (
    select p.verified_by as id, count(*)::int as cnt
    from public.payments p
    where p.verification_status = 'VERIFIED'
      and p.verified_by is not null
      and p.received_at >= v_start_ts
      and p.received_at < v_end_ts
    group by p.verified_by
  ),
  activity as (
    select
      pr.id,
      pr.full_name,
      coalesce(orr.cnt, 0) as orders_received,
      coalesce(sc.cnt, 0) as status_changes,
      coalesce(qs.cnt, 0) as qc_submissions,
      coalesce(pv.cnt, 0) as payments_verified
    from public.profiles pr
    left join orders_received orr on orr.id = pr.id
    left join status_changes sc on sc.id = pr.id
    left join qc_submissions qs on qs.id = pr.id
    left join payments_verified pv on pv.id = pr.id
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'profile_id', a.id,
        'full_name', a.full_name,
        'orders_received', a.orders_received,
        'status_changes', a.status_changes,
        'qc_submissions', a.qc_submissions,
        'payments_verified', a.payments_verified
      )
      order by (a.orders_received + a.status_changes + a.qc_submissions + a.payments_verified) desc, a.full_name
    ),
    '[]'::jsonb
  )
  into v_rows
  from activity a
  where (a.orders_received + a.status_changes + a.qc_submissions + a.payments_verified) > 0;

  return jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'rows', v_rows
  );
end;
$$;

create or replace function public.report_delayed(p_as_of date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_as_of date;
  v_cutoff timestamptz;
  v_financial boolean;
  v_rows jsonb;
begin
  perform private.assert_permission('reports.operational.view');

  v_as_of := coalesce(p_as_of, (now() at time zone 'Asia/Jakarta')::date);
  v_cutoff := case
    when p_as_of is null then now()
    else private.jakarta_day_start(v_as_of + 1)
  end;
  v_financial := private.has_permission('reports.financial.view');

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'order_id', x.id,
        'order_number', x.order_number,
        'customer_name', x.customer_name,
        'order_status', x.order_status,
        'payment_status', x.payment_status,
        'due_date', x.due_date,
        'days_overdue', greatest(1, ceil(extract(epoch from (v_cutoff - x.due_date)) / 86400))::int,
        'total_amount', case when v_financial then to_jsonb(x.total_amount) else 'null'::jsonb end
      )
      order by x.due_date
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select o.id, o.order_number, c.name as customer_name, o.order_status, o.payment_status, o.due_date, o.total_amount
    from public.orders o
    join public.customers c on c.id = o.customer_id
    where o.order_status not in ('COMPLETED', 'CANCELLED')
      and o.due_date is not null
      and o.due_date < v_cutoff
    order by o.due_date
    limit 200
  ) x;

  return jsonb_build_object(
    'as_of', v_as_of,
    'include_financial', v_financial,
    'rows', v_rows
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Audit ekspor laporan
-- ---------------------------------------------------------------------------

create or replace function public.log_report_export(
  p_report_type text,
  p_format text,
  p_filters jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_permission('reports.export');

  if p_report_type is null or btrim(p_report_type) = '' then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Jenis laporan wajib diisi.';
  end if;
  if p_format is null or p_format not in ('pdf', 'xlsx') then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Format ekspor harus pdf atau xlsx.';
  end if;

  perform private.write_audit(
    'report.export',
    'report',
    null,
    null,
    jsonb_build_object(
      'report_type', p_report_type,
      'format', p_format,
      'filters', coalesce(p_filters, '{}'::jsonb)
    )
  );

  return jsonb_build_object('logged', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on function private.jakarta_day_start(date) from public;
revoke all on function private.assert_report_range(date, date, integer) from public;
revoke all on function private.revenue_between(timestamptz, timestamptz) from public;
revoke all on function private.cash_received_between(timestamptz, timestamptz) from public;
revoke all on function private.expenses_between(date, date) from public;
revoke all on function private.receivables_as_of(timestamptz) from public;
revoke all on function private.inventory_usage_cost_between(timestamptz, timestamptz) from public;

revoke all on function public.get_dashboard_summary(date) from public;
revoke all on function public.get_dashboard_trend(date, date) from public;
revoke all on function public.report_revenue(date, date) from public;
revoke all on function public.report_payments(date, date) from public;
revoke all on function public.report_expenses(date, date) from public;
revoke all on function public.report_orders(date, date, text, text, uuid, uuid) from public;
revoke all on function public.report_inventory(date, date) from public;
revoke all on function public.report_services(date, date) from public;
revoke all on function public.report_customers(date, date) from public;
revoke all on function public.report_employees(date, date) from public;
revoke all on function public.report_delayed(date) from public;
revoke all on function public.log_report_export(text, text, jsonb) from public;

grant execute on function public.get_dashboard_summary(date) to authenticated, service_role;
grant execute on function public.get_dashboard_trend(date, date) to authenticated, service_role;
grant execute on function public.report_revenue(date, date) to authenticated, service_role;
grant execute on function public.report_payments(date, date) to authenticated, service_role;
grant execute on function public.report_expenses(date, date) to authenticated, service_role;
grant execute on function public.report_orders(date, date, text, text, uuid, uuid) to authenticated, service_role;
grant execute on function public.report_inventory(date, date) to authenticated, service_role;
grant execute on function public.report_services(date, date) to authenticated, service_role;
grant execute on function public.report_customers(date, date) to authenticated, service_role;
grant execute on function public.report_employees(date, date) to authenticated, service_role;
grant execute on function public.report_delayed(date) to authenticated, service_role;
grant execute on function public.log_report_export(text, text, jsonb) to authenticated, service_role;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- MIGRATION: 20261223000009_phase6_admin_settings_rpcs.sql
-- <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

-- LaundryOS — Fase 6 Finalization
-- Administrasi karyawan, business settings, cron reminders, cleanup idempotency.

-- ---------------------------------------------------------------------------
-- Karyawan
-- ---------------------------------------------------------------------------

create or replace function private.employee_json(p_profile public.profiles)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_profile.id,
    'email', p_profile.email,
    'full_name', p_profile.full_name,
    'phone', p_profile.phone,
    'role_id', p_profile.role_id,
    'is_active', p_profile.is_active,
    'employment_status', p_profile.employment_status,
    'created_at', p_profile.created_at,
    'updated_at', p_profile.updated_at
  )
$$;

create or replace function private.is_role_owner(p_role_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.roles r where r.id = p_role_id and r.name = 'OWNER'
  );
$$;

create or replace function private.active_owner_count(p_exclude uuid default null)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
  from public.profiles p
  join public.roles r on r.id = p.role_id
  where r.name = 'OWNER'
    and p.is_active = true
    and (p_exclude is null or p.id <> p_exclude);
$$;

create or replace function public.create_employee_profile(
  p_user_id uuid,
  p_email text,
  p_full_name text,
  p_phone text,
  p_role_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_email text;
  v_name text;
begin
  perform private.assert_permission('employees.manage');

  v_email := lower(btrim(coalesce(p_email, '')));
  v_name := btrim(coalesce(p_full_name, ''));

  if p_user_id is null then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:ID pengguna wajib diisi.';
  end if;
  if v_email = '' or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Format email tidak valid.';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Nama karyawan 2-120 karakter.';
  end if;
  if p_role_id is null or not exists (select 1 from public.roles r where r.id = p_role_id) then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Role tidak ditemukan.';
  end if;
  if exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception using errcode = '23505', message = 'CONFLICT:Profil karyawan sudah ada.';
  end if;
  if exists (select 1 from public.profiles p where lower(p.email) = v_email) then
    raise exception using errcode = '23505', message = 'CONFLICT:Email sudah digunakan.';
  end if;

  insert into public.profiles (id, email, full_name, phone, role_id, is_active, employment_status)
  values (
    p_user_id,
    v_email,
    v_name,
    nullif(btrim(coalesce(p_phone, '')), ''),
    p_role_id,
    true,
    'ACTIVE'
  )
  returning * into v_profile;

  perform private.write_audit(
    'employee.created',
    'profiles',
    v_profile.id,
    null,
    jsonb_build_object(
      'email', v_profile.email,
      'full_name', v_profile.full_name,
      'phone', v_profile.phone,
      'role_id', v_profile.role_id,
      'is_active', v_profile.is_active,
      'employment_status', v_profile.employment_status
    )
  );

  return private.employee_json(v_profile);
end;
$$;

create or replace function public.update_employee(
  p_profile_id uuid,
  p_full_name text,
  p_phone text,
  p_role_id uuid,
  p_employment_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_old jsonb;
  v_name text;
begin
  perform private.assert_permission('employees.manage');

  select * into v_profile from public.profiles where id = p_profile_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Karyawan tidak ditemukan.';
  end if;

  v_name := btrim(coalesce(p_full_name, ''));
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Nama karyawan 2-120 karakter.';
  end if;
  if p_role_id is null or not exists (select 1 from public.roles r where r.id = p_role_id) then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Role tidak ditemukan.';
  end if;
  if coalesce(p_employment_status, '') not in ('ACTIVE', 'INACTIVE', 'ON_LEAVE') then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Status kepegawaian tidak valid.';
  end if;

  if private.is_role_owner(v_profile.role_id)
    and not private.is_role_owner(p_role_id)
    and v_profile.is_active
    and private.active_owner_count(v_profile.id) = 0
  then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Owner aktif terakhir tidak dapat diubah perannya.';
  end if;

  v_old := jsonb_build_object(
    'full_name', v_profile.full_name,
    'phone', v_profile.phone,
    'role_id', v_profile.role_id,
    'employment_status', v_profile.employment_status
  );

  update public.profiles
  set full_name = v_name,
      phone = nullif(btrim(coalesce(p_phone, '')), ''),
      role_id = p_role_id,
      employment_status = p_employment_status
  where id = p_profile_id
  returning * into v_profile;

  perform private.write_audit(
    'employee.updated',
    'profiles',
    v_profile.id,
    v_old,
    jsonb_build_object(
      'full_name', v_profile.full_name,
      'phone', v_profile.phone,
      'role_id', v_profile.role_id,
      'employment_status', v_profile.employment_status,
      'reason', nullif(btrim(coalesce(p_reason, '')), '')
    )
  );

  return private.employee_json(v_profile);
end;
$$;

create or replace function public.set_employee_status(
  p_profile_id uuid,
  p_is_active boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_old jsonb;
begin
  perform private.assert_permission('employees.manage');

  if p_is_active is null then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Status aktif wajib diisi.';
  end if;

  select * into v_profile from public.profiles where id = p_profile_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Karyawan tidak ditemukan.';
  end if;

  if p_is_active = false and p_profile_id = auth.uid() then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Anda tidak dapat menonaktifkan akun sendiri.';
  end if;

  if p_is_active = false
    and v_profile.is_active
    and private.is_role_owner(v_profile.role_id)
    and private.active_owner_count(v_profile.id) = 0
  then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Owner aktif terakhir tidak dapat dinonaktifkan.';
  end if;

  v_old := jsonb_build_object('is_active', v_profile.is_active);

  update public.profiles
  set is_active = p_is_active
  where id = p_profile_id
  returning * into v_profile;

  perform private.write_audit(
    'employee.status.change',
    'profiles',
    v_profile.id,
    v_old,
    jsonb_build_object(
      'is_active', v_profile.is_active,
      'reason', nullif(btrim(coalesce(p_reason, '')), '')
    )
  );

  return private.employee_json(v_profile);
end;
$$;

-- ---------------------------------------------------------------------------
-- Business settings
-- ---------------------------------------------------------------------------

create or replace function private.upsert_business_setting(
  p_key text,
  p_value jsonb,
  p_old jsonb,
  p_updated_by uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.business_settings (setting_key, setting_value, updated_by, updated_at)
  values (p_key, coalesce(p_value, 'null'::jsonb), p_updated_by, now())
  on conflict (setting_key) do update
    set setting_value = excluded.setting_value,
        updated_by = excluded.updated_by,
        updated_at = now();
end;
$$;

create or replace function public.save_business_settings(
  p_settings jsonb,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_value jsonb;
  v_old jsonb;
  v_old_map jsonb := '{}'::jsonb;
  v_new_map jsonb := '{}'::jsonb;
  v_receipt jsonb;
  v_template uuid;
  v_allowed text[] := array[
    'business.name',
    'business.address',
    'business.phone',
    'business.email',
    'order.number_format',
    'order.default_due_hours',
    'receipt.format',
    'notifications.due_soon_hours',
    'qc.default_template_id'
  ];
begin
  perform private.assert_permission('settings.manage');

  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Data pengaturan tidak valid.';
  end if;

  for v_key in select jsonb_object_keys(p_settings)
  loop
    if not (v_key = any(v_allowed)) then
      raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Key pengaturan tidak dikenal: ' || v_key;
    end if;

    v_value := p_settings -> v_key;

    if v_key = 'business.name' then
      if jsonb_typeof(v_value) <> 'string'
        or char_length(btrim(v_value #>> '{}')) < 1
        or char_length(btrim(v_value #>> '{}')) > 120
      then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Nama bisnis 1-120 karakter.';
      end if;
      v_value := to_jsonb(btrim(v_value #>> '{}'));
    elsif v_key = 'business.address' then
      if jsonb_typeof(v_value) <> 'string' or char_length(v_value #>> '{}') > 500 then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Alamat maksimal 500 karakter.';
      end if;
      v_value := to_jsonb(btrim(v_value #>> '{}'));
    elsif v_key = 'business.phone' then
      if jsonb_typeof(v_value) <> 'string' or char_length(v_value #>> '{}') > 30 then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Telepon maksimal 30 karakter.';
      end if;
      v_value := to_jsonb(btrim(v_value #>> '{}'));
    elsif v_key = 'business.email' then
      if jsonb_typeof(v_value) <> 'string' or char_length(v_value #>> '{}') > 254 then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Email maksimal 254 karakter.';
      end if;
      v_value := to_jsonb(lower(btrim(v_value #>> '{}')));
      if (v_value #>> '{}') <> '' and (v_value #>> '{}') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Format email bisnis tidak valid.';
      end if;
    elsif v_key = 'order.number_format' then
      if jsonb_typeof(v_value) <> 'string' or char_length(v_value #>> '{}') > 40 then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Format nomor pesanan maksimal 40 karakter.';
      end if;
      if (v_value #>> '{}') !~ '^[A-Za-z0-9._-]+(\{YYYYMMDD\})?[A-Za-z0-9._-]*\{SEQ:[1-9]\}[A-Za-z0-9._-]*$' then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Format nomor pesanan harus memuat {SEQ:n} dan token yang didukung.';
      end if;
    elsif v_key = 'order.default_due_hours' then
      if jsonb_typeof(v_value) <> 'number'
        or (v_value #>> '{}')::numeric < 1
        or (v_value #>> '{}')::numeric > 720
        or (v_value #>> '{}')::numeric <> trunc((v_value #>> '{}')::numeric)
      then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Due date default harus 1-720 jam.';
      end if;
      v_value := to_jsonb(((v_value #>> '{}')::numeric)::integer);
    elsif v_key = 'notifications.due_soon_hours' then
      if jsonb_typeof(v_value) <> 'number'
        or (v_value #>> '{}')::numeric < 1
        or (v_value #>> '{}')::numeric > 168
        or (v_value #>> '{}')::numeric <> trunc((v_value #>> '{}')::numeric)
      then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Batas pengingat jatuh tempo harus 1-168 jam.';
      end if;
      v_value := to_jsonb(((v_value #>> '{}')::numeric)::integer);
    elsif v_key = 'receipt.format' then
      if jsonb_typeof(v_value) <> 'object' then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Format nota tidak valid.';
      end if;
      if exists (
        select 1 from jsonb_object_keys(v_value) k
        where k not in ('paper', 'show_logo', 'show_qr', 'footer')
      ) then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Format nota memuat field tidak dikenal.';
      end if;
      if (v_value ->> 'paper') not in ('58mm', '80mm') then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Ukuran kertas nota harus 58mm atau 80mm.';
      end if;
      if jsonb_typeof(v_value -> 'show_logo') <> 'boolean' or jsonb_typeof(v_value -> 'show_qr') <> 'boolean' then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Opsi logo/QR nota harus boolean.';
      end if;
      if jsonb_typeof(v_value -> 'footer') <> 'string' or char_length(v_value ->> 'footer') > 200 then
        raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Footer nota maksimal 200 karakter.';
      end if;
      v_receipt := jsonb_build_object(
        'paper', v_value ->> 'paper',
        'show_logo', (v_value ->> 'show_logo')::boolean,
        'show_qr', (v_value ->> 'show_qr')::boolean,
        'footer', btrim(v_value ->> 'footer')
      );
      v_value := v_receipt;
    elsif v_key = 'qc.default_template_id' then
      if v_value is null or v_value = 'null'::jsonb then
        v_value := 'null'::jsonb;
      else
        if jsonb_typeof(v_value) <> 'string' then
          raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Template QC tidak valid.';
        end if;
        v_template := (v_value #>> '{}')::uuid;
        if not exists (
          select 1 from public.qc_templates t where t.id = v_template and t.is_active
        ) then
          raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Template QC tidak ditemukan atau nonaktif.';
        end if;
        v_value := to_jsonb(v_template);
      end if;
    end if;

    select s.setting_value
    into v_old
    from public.business_settings s
    where s.setting_key = v_key;

    v_old_map := v_old_map || jsonb_build_object(v_key, coalesce(v_old, 'null'::jsonb));
    v_new_map := v_new_map || jsonb_build_object(v_key, coalesce(v_value, 'null'::jsonb));

    perform private.upsert_business_setting(v_key, v_value, v_old, auth.uid());
  end loop;

  perform private.write_audit(
    'settings.update',
    'business_settings',
    null,
    v_old_map,
    v_new_map || jsonb_build_object('reason', nullif(btrim(coalesce(p_reason, '')), ''))
  );

  return v_new_map;
end;
$$;

create or replace function public.set_business_logo_path(p_logo_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_path text;
begin
  perform private.assert_permission('settings.manage');

  v_path := nullif(btrim(coalesce(p_logo_path, '')), '');
  if v_path is not null and v_path !~ '^logo/[A-Za-z0-9-]+\.(png|jpg|jpeg|webp)$' then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR:Path logo tidak valid.';
  end if;

  select s.setting_value into v_old
  from public.business_settings s
  where s.setting_key = 'business.logo_path';

  perform private.upsert_business_setting('business.logo_path', to_jsonb(v_path), v_old, auth.uid());

  perform private.write_audit(
    'settings.update',
    'business_settings',
    null,
    jsonb_build_object('business.logo_path', coalesce(v_old, 'null'::jsonb)),
    jsonb_build_object('business.logo_path', to_jsonb(v_path))
  );

  return jsonb_build_object('logo_path', v_path);
end;
$$;

-- ---------------------------------------------------------------------------
-- Pengingat jatuh tempo memakai setting notifications.due_soon_hours
-- ---------------------------------------------------------------------------

create or replace function public.generate_order_reminders()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_due_soon integer := 0;
  v_overdue integer := 0;
  v_order record;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_hours integer;
begin
  perform private.assert_permission('notifications.view');

  select greatest(
    1,
    least(
      168,
      coalesce((
        select (s.setting_value #>> '{}')::integer
        from public.business_settings s
        where s.setting_key = 'notifications.due_soon_hours'
      ), 24)
    )
  )
  into v_hours;

  for v_order in
    select o.id, o.order_number, o.due_date
    from public.orders o
    where o.order_status not in ('COMPLETED', 'CANCELLED')
      and o.due_date is not null
      and o.due_date < now() + make_interval(hours => v_hours)
  loop
    if v_order.due_date < now() then
      if not exists (
        select 1 from public.notifications n
        where n.recipient_id = auth.uid()
          and n.type = 'ORDER_OVERDUE'
          and n.entity_type = 'orders'
          and n.entity_id = v_order.id
          and (n.created_at at time zone 'Asia/Jakarta')::date = v_today
      ) then
        insert into public.notifications (
          recipient_id, type, title, message, entity_type, entity_id
        )
        values (
          auth.uid(),
          'ORDER_OVERDUE',
          'Pesanan terlambat',
          'Pesanan ' || v_order.order_number || ' sudah melewati jatuh tempo.',
          'orders',
          v_order.id
        );
        v_overdue := v_overdue + 1;
      end if;
    else
      if not exists (
        select 1 from public.notifications n
        where n.recipient_id = auth.uid()
          and n.type = 'ORDER_DUE_SOON'
          and n.entity_type = 'orders'
          and n.entity_id = v_order.id
          and (n.created_at at time zone 'Asia/Jakarta')::date = v_today
      ) then
        insert into public.notifications (
          recipient_id, type, title, message, entity_type, entity_id
        )
        values (
          auth.uid(),
          'ORDER_DUE_SOON',
          'Pesanan mendekati jatuh tempo',
          'Pesanan ' || v_order.order_number || ' jatuh tempo dalam ' || v_hours || ' jam.',
          'orders',
          v_order.id
        );
        v_due_soon := v_due_soon + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object('due_soon', v_due_soon, 'overdue', v_overdue, 'hours', v_hours);
end;
$$;

-- ---------------------------------------------------------------------------
-- Cron (service_role only)
-- ---------------------------------------------------------------------------

create or replace function public.generate_all_order_reminders()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_due_soon integer := 0;
  v_overdue integer := 0;
  v_recipients integer := 0;
  v_order record;
  v_recipient record;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_hours integer;
begin
  select greatest(
    1,
    least(
      168,
      coalesce((
        select (s.setting_value #>> '{}')::integer
        from public.business_settings s
        where s.setting_key = 'notifications.due_soon_hours'
      ), 24)
    )
  )
  into v_hours;

  for v_recipient in
    select p.id
    from public.profiles p
    join public.role_permissions rp on rp.role_id = p.role_id
    join public.permissions perm on perm.id = rp.permission_id
    where p.is_active = true
      and perm.code = 'notifications.view'
    group by p.id
  loop
    v_recipients := v_recipients + 1;

    for v_order in
      select o.id, o.order_number, o.due_date
      from public.orders o
      where o.order_status not in ('COMPLETED', 'CANCELLED')
        and o.due_date is not null
        and o.due_date < now() + make_interval(hours => v_hours)
    loop
      if v_order.due_date < now() then
        if not exists (
          select 1 from public.notifications n
          where n.recipient_id = v_recipient.id
            and n.type = 'ORDER_OVERDUE'
            and n.entity_type = 'orders'
            and n.entity_id = v_order.id
            and (n.created_at at time zone 'Asia/Jakarta')::date = v_today
        ) then
          insert into public.notifications (
            recipient_id, type, title, message, entity_type, entity_id
          )
          values (
            v_recipient.id,
            'ORDER_OVERDUE',
            'Pesanan terlambat',
            'Pesanan ' || v_order.order_number || ' sudah melewati jatuh tempo.',
            'orders',
            v_order.id
          );
          v_overdue := v_overdue + 1;
        end if;
      else
        if not exists (
          select 1 from public.notifications n
          where n.recipient_id = v_recipient.id
            and n.type = 'ORDER_DUE_SOON'
            and n.entity_type = 'orders'
            and n.entity_id = v_order.id
            and (n.created_at at time zone 'Asia/Jakarta')::date = v_today
        ) then
          insert into public.notifications (
            recipient_id, type, title, message, entity_type, entity_id
          )
          values (
            v_recipient.id,
            'ORDER_DUE_SOON',
            'Pesanan mendekati jatuh tempo',
            'Pesanan ' || v_order.order_number || ' jatuh tempo dalam ' || v_hours || ' jam.',
            'orders',
            v_order.id
          );
          v_due_soon := v_due_soon + 1;
        end if;
      end if;
    end loop;
  end loop;

  return jsonb_build_object(
    'due_soon', v_due_soon,
    'overdue', v_overdue,
    'recipients', v_recipients,
    'hours', v_hours
  );
end;
$$;

create or replace function public.cleanup_expired_idempotency_keys()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.idempotency_keys where expires_at < now();
  get diagnostics v_deleted = row_count;
  return jsonb_build_object('deleted', v_deleted);
end;
$$;

-- ---------------------------------------------------------------------------
-- QC memakai setting qc.default_template_id sebagai preferensi template
-- ---------------------------------------------------------------------------

create or replace function public.start_quality_check(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_check public.quality_checks%rowtype;
  v_existing boolean := false;
  v_template_id uuid;
  v_default_template_id uuid;
  v_service_id uuid;
  v_item public.qc_template_items%rowtype;
begin
  perform private.assert_permission('qc.perform');

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND:Pesanan tidak ditemukan.';
  end if;

  if v_order.order_status <> 'QUALITY_CONTROL' then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION:QC hanya dapat dilakukan saat pesanan berada di tahap Quality control.';
  end if;

  select * into v_check from public.quality_checks where order_id = p_order_id for update;
  if found then
    v_existing := true;
    if v_check.status = 'PASSED' then
      raise exception using errcode = 'P0001', message = 'CONFLICT:Quality control untuk pesanan ini sudah lulus.';
    end if;
  end if;

  select oi.service_id
  into v_service_id
  from public.order_items oi
  where oi.order_id = p_order_id
    and oi.service_id is not null
  order by oi.id
  limit 1;

  select (s.setting_value #>> '{}')::uuid
  into v_default_template_id
  from public.business_settings s
  where s.setting_key = 'qc.default_template_id'
    and jsonb_typeof(s.setting_value) = 'string'
    and (s.setting_value #>> '{}') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  select t.id
  into v_template_id
  from public.qc_templates t
  where t.is_active
    and (t.service_id = v_service_id or t.service_id is null)
  order by
    case when t.service_id = v_service_id then 0 else 1 end,
    case when t.id = v_default_template_id then 0 else 1 end,
    t.created_at asc
  limit 1;

  if v_template_id is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_ERROR:Template QC aktif belum tersedia.';
  end if;

  if v_existing then
    delete from public.quality_check_items where quality_check_id = v_check.id;
    update public.quality_checks
    set inspector_id = auth.uid(),
        status = 'DRAFT',
        notes = null,
        inspected_at = null,
        damage_report = null,
        stain_report = null,
        photo_paths = '{}'
    where id = v_check.id
    returning * into v_check;
  else
    insert into public.quality_checks (order_id, inspector_id, status)
    values (p_order_id, auth.uid(), 'DRAFT')
    returning * into v_check;
  end if;

  for v_item in
    select *
    from public.qc_template_items
    where template_id = v_template_id
    order by sort_order, id
  loop
    insert into public.quality_check_items (
      quality_check_id, template_item_id, label_snapshot, is_required_snapshot
    )
    values (
      v_check.id, v_item.id, v_item.label, v_item.is_required
    );
  end loop;

  perform private.write_audit(
    'qc.start',
    'quality_checks',
    v_check.id,
    null,
    jsonb_build_object('order_id', p_order_id, 'template_id', v_template_id)
  );

  return jsonb_build_object(
    'id', v_check.id,
    'order_id', p_order_id,
    'status', 'DRAFT'
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on function private.employee_json(public.profiles) from public;
revoke all on function private.is_role_owner(uuid) from public;
revoke all on function private.active_owner_count(uuid) from public;
revoke all on function private.upsert_business_setting(text, jsonb, jsonb, uuid) from public;

revoke all on function public.create_employee_profile(uuid, text, text, text, uuid) from public;
revoke all on function public.update_employee(uuid, text, text, uuid, text, text) from public;
revoke all on function public.set_employee_status(uuid, boolean, text) from public;
revoke all on function public.save_business_settings(jsonb, text) from public;
revoke all on function public.set_business_logo_path(text) from public;
revoke all on function public.generate_order_reminders() from public;
revoke all on function public.generate_all_order_reminders() from public;
revoke all on function public.cleanup_expired_idempotency_keys() from public;

grant execute on function public.create_employee_profile(uuid, text, text, text, uuid) to authenticated, service_role;
grant execute on function public.update_employee(uuid, text, text, uuid, text, text) to authenticated, service_role;
grant execute on function public.set_employee_status(uuid, boolean, text) to authenticated, service_role;
grant execute on function public.save_business_settings(jsonb, text) to authenticated, service_role;
grant execute on function public.set_business_logo_path(text) to authenticated, service_role;
grant execute on function public.generate_order_reminders() to authenticated, service_role;
grant execute on function public.generate_all_order_reminders() to service_role;
grant execute on function public.cleanup_expired_idempotency_keys() to service_role;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- SEED: supabase/seed.sql
-- <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

-- LaundryOS — Seed lokal/test (Fase 1 Foundation).
-- Tidak ada akun pengguna dengan password default. Buat akun owner pertama
-- secara manual melalui Supabase Studio / Admin API lalu buat profilnya.

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------

insert into public.roles (name, description) values
  ('OWNER', 'Pemilik bisnis dengan akses penuh termasuk pengaturan, karyawan, dan laporan keuangan.'),
  ('ADMIN', 'Mengelola operasional harian, pesanan, pelanggan, layanan, pembayaran, dan pengeluaran.'),
  ('OPERATOR', 'Menjalankan operasional laundry: pesanan, workflow, QC, dan scan QR.')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

insert into public.permissions (code, description) values
  ('dashboard.view', 'Melihat dasbor operasional'),
  ('dashboard.financial.view', 'Melihat ringkasan finansial di dasbor'),
  ('orders.view', 'Melihat pesanan'),
  ('orders.create', 'Membuat pesanan'),
  ('orders.update', 'Mengubah pesanan pada status RECEIVED'),
  ('orders.cancel', 'Membatalkan pesanan'),
  ('orders.correct', 'Koreksi pesanan setelah diproses'),
  ('orders.recalculate', 'Menghitung ulang total pesanan'),
  ('customers.view', 'Melihat data pelanggan'),
  ('customers.manage', 'Menambah dan mengubah data pelanggan'),
  ('services.view', 'Melihat layanan'),
  ('services.manage', 'Mengelola layanan dan harga'),
  ('workflow.view', 'Melihat antrean dan status operasional'),
  ('workflow.transition', 'Mengubah status workflow pesanan'),
  ('workflow.correct', 'Koreksi status workflow pesanan'),
  ('payments.view', 'Melihat pembayaran'),
  ('payments.manage', 'Mencatat pembayaran'),
  ('payments.verify', 'Memverifikasi atau menolak pembayaran digital'),
  ('payments.reverse', 'Melakukan reversal pembayaran'),
  ('expenses.view', 'Melihat pengeluaran'),
  ('expenses.create', 'Mencatat pengeluaran'),
  ('expenses.manage', 'Mengelola dan membatalkan pengeluaran'),
  ('inventory.view', 'Melihat inventaris'),
  ('inventory.manage', 'Mengelola inventaris dan transaksi stok'),
  ('employees.view', 'Melihat data karyawan'),
  ('employees.manage', 'Mengelola akun dan role karyawan'),
  ('qc.view', 'Melihat data quality control'),
  ('qc.perform', 'Melakukan inspeksi quality control'),
  ('reports.operational.view', 'Melihat laporan operasional'),
  ('reports.financial.view', 'Melihat laporan keuangan'),
  ('reports.export', 'Mengekspor laporan'),
  ('settings.view', 'Melihat pengaturan bisnis'),
  ('settings.manage', 'Mengubah pengaturan bisnis'),
  ('audit.view', 'Melihat audit log'),
  ('notifications.view', 'Melihat notifikasi'),
  ('qr.scan', 'Memindai QR pesanan'),
  ('ai.use', 'Menggunakan AI assistant (opsional pasca-MVP)')
on conflict (code) do nothing;

-- ---------------------------------------------------------------------------
-- Role permission matrix (selaras dengan src/lib/permissions/codes.ts)
-- ---------------------------------------------------------------------------

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.name = 'OWNER'
on conflict (role_id, permission_id) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'dashboard.view',
  'orders.view', 'orders.create', 'orders.update', 'orders.cancel', 'orders.recalculate',
  'customers.view', 'customers.manage',
  'services.view',
  'workflow.view', 'workflow.transition',
  'payments.view', 'payments.manage', 'payments.verify',
  'expenses.view', 'expenses.create',
  'inventory.view',
  'qc.view', 'qc.perform',
  'reports.operational.view', 'reports.export',
  'notifications.view',
  'qr.scan',
  'ai.use'
)
where r.name = 'ADMIN'
on conflict (role_id, permission_id) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'dashboard.view',
  'orders.view',
  'customers.view',
  'services.view',
  'workflow.view', 'workflow.transition',
  'inventory.view',
  'qc.view', 'qc.perform',
  'notifications.view',
  'qr.scan'
)
where r.name = 'OPERATOR'
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- Kategori pengeluaran default
-- ---------------------------------------------------------------------------

insert into public.expense_categories (name, description) values
  ('Bahan laundry', 'Detergen, pewangi, dan bahan habis pakai'),
  ('Listrik', 'Tagihan listrik operasional'),
  ('Air', 'Tagihan air operasional'),
  ('Gaji', 'Gaji dan upah karyawan'),
  ('Sewa', 'Sewa tempat dan bangunan'),
  ('Perawatan mesin', 'Servis dan perawatan mesin laundry'),
  ('Transportasi', 'Biaya transportasi operasional'),
  ('Lain-lain', 'Pengeluaran lain yang tidak masuk kategori utama')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Kategori inventaris default
-- ---------------------------------------------------------------------------

insert into public.inventory_categories (name, description) values
  ('Detergen', 'Bahan pembersih utama'),
  ('Pewangi', 'Pewangi dan pelembut kain'),
  ('Plastik', 'Plastik kemasan dan kantong'),
  ('Lain-lain', 'Bahan pendukung lainnya')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Template QC default + 6 item checklist
-- ---------------------------------------------------------------------------

do $$
declare
  v_template_id uuid;
begin
  select id into v_template_id
  from public.qc_templates
  where name = 'Pemeriksaan Standar'
  limit 1;

  if v_template_id is null then
    insert into public.qc_templates (name, service_id, is_active)
    values ('Pemeriksaan Standar', null, true)
    returning id into v_template_id;

    insert into public.qc_template_items (template_id, label, is_required, sort_order)
    values
      (v_template_id, 'Jumlah pakaian sesuai', true, 1),
      (v_template_id, 'Pakaian bersih', true, 2),
      (v_template_id, 'Pakaian kering', true, 3),
      (v_template_id, 'Pesanan sudah disetrika jika termasuk layanan', true, 4),
      (v_template_id, 'Tidak ada pakaian tertukar', true, 5),
      (v_template_id, 'Pengemasan selesai', true, 6);
  end if;

  insert into public.business_settings (setting_key, setting_value)
  values ('qc.default_template_id', to_jsonb(v_template_id))
  on conflict (setting_key) do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- Settings default
-- ---------------------------------------------------------------------------

insert into public.business_settings (setting_key, setting_value) values
  ('business.name', to_jsonb('LaundryOS'::text)),
  ('business.logo_path', 'null'::jsonb),
  ('business.address', to_jsonb(''::text)),
  ('business.phone', to_jsonb(''::text)),
  ('business.email', to_jsonb(''::text)),
  ('locale.timezone', to_jsonb('Asia/Jakarta'::text)),
  ('locale.currency', to_jsonb('IDR'::text)),
  ('order.number_format', to_jsonb('LDR-{YYYYMMDD}-{SEQ:4}'::text)),
  ('order.default_due_hours', to_jsonb(48)),
  ('receipt.format', jsonb_build_object(
    'paper', '80mm',
    'show_logo', true,
    'show_qr', true,
    'footer', 'Terima kasih'
  )),
  ('inventory.allow_negative_stock', to_jsonb(false)),
  ('pricing.rounding', to_jsonb('ROUND_HALF_UP'::text)),
  ('notifications.due_soon_hours', to_jsonb(24)),
  ('ai_assistant_enabled', to_jsonb(false))
on conflict (setting_key) do nothing;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- STORAGE: bucket + RLS policy
-- <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('qc-photos', 'qc-photos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('business-assets', 'business-assets', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- qc-photos (private): user terautentikasi dengan izin qc.perform boleh upload,
-- dan user dengan izin qc.view boleh membaca (untuk signed URL 300 detik).
drop policy if exists "laundryos_qc_photos_insert_perform" on storage.objects;
create policy "laundryos_qc_photos_insert_perform"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'qc-photos'
    and (select private.has_permission('qc.perform'))
  );

drop policy if exists "laundryos_qc_photos_select_viewer" on storage.objects;
create policy "laundryos_qc_photos_select_viewer"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'qc-photos'
    and (select private.has_permission('qc.view'))
  );

-- business-assets (public read untuk logo): upload/hapus hanya lewat service role
-- di server setelah otorisasi settings.manage, sehingga tidak perlu policy tulis
-- untuk role authenticated.

-- Verifikasi cepat hasil setup:
select
  (select count(*) from public.roles) as roles,
  (select count(*) from public.permissions) as permissions,
  (select count(*) from public.business_settings) as settings,
  (select count(*) from public.qc_template_items) as qc_template_items,
  (select count(*) from storage.buckets where id in ('qc-photos', 'business-assets')) as storage_buckets;
