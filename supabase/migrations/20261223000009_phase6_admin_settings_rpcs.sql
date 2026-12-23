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
