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
