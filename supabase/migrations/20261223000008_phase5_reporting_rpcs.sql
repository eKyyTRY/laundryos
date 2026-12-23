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
