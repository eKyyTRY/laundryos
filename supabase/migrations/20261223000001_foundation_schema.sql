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
