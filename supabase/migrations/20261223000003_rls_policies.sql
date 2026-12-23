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
