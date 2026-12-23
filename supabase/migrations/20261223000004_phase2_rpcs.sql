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
