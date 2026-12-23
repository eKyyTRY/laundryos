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
