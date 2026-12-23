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
