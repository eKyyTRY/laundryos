# Database LaundryOS

**Status:** Approved  
**Sumber terkait:** `PRD.md` §7–§8, `docs/ARCHITECTURE.md`, `docs/API.md`

## 1. Konvensi

- Primary key: UUID (`gen_random_uuid()`).
- Foreign key: UUID.
- Waktu: `TIMESTAMPTZ`, disimpan UTC; tampilan `Asia/Jakarta`.
- Uang: `BIGINT` rupiah bulat; tidak ada float.
- Quantity/berat: `NUMERIC(12,2)`.
- Status: PostgreSQL enum atau `CHECK`.
- `created_at`/`updated_at` pada tabel yang relevan; trigger `updated_at`.
- Soft delete/nonaktif untuk master data yang memiliki histori.
- Histori transaksi (payment, reversal, expense, inventory, status, audit) tidak dihapus.

## 2. Enum & Nilai Status

| Domain | Nilai |
|---|---|
| Role | `OWNER`, `ADMIN`, `OPERATOR` |
| `orders.order_status` | `RECEIVED`, `SORTING`, `WASHING`, `DRYING`, `IRONING`, `QUALITY_CONTROL`, `PACKAGING`, `READY_FOR_PICKUP`, `COMPLETED`, `CANCELLED` |
| `orders.payment_status` | `UNPAID`, `PARTIAL`, `PAID`, `REFUNDED` |
| `services.pricing_type` | `PER_KG`, `PER_ITEM`, `FIXED` |
| `payments.payment_method` | `CASH`, `QRIS`, `BANK_TRANSFER` |
| `payments.verification_status` | `PENDING`, `VERIFIED`, `REJECTED` |
| `inventory_transactions.transaction_type` | `STOCK_IN`, `STOCK_OUT`, `ADJUSTMENT`, `PURCHASE`, `USAGE`, `WASTE` |
| `expenses.status` (aditif) | `ACTIVE`, `CANCELLED` |
| `quality_checks.status` | `DRAFT`, `PASSED`, `FAILED` |
| `profiles.employment_status` (aditif) | `ACTIVE`, `INACTIVE`, `ON_LEAVE` |

## 3. Tabel

Tabel dan kolom dasar mengikuti `PRD.md` §7.3. Ringkasan per domain:

- **Auth/Employee:** `profiles`, `roles`, `permissions`, `role_permissions`.
- **Customer:** `customers`.
- **Services:** `services`, `service_price_histories`.
- **Orders:** `orders`, `order_items`, `order_status_histories`, `order_qr_codes`.
- **Payments:** `payments`, `payment_reversals`.
- **Inventory:** `inventory_categories`, `inventory_items`, `suppliers`, `inventory_transactions`.
- **Finance:** `expense_categories`, `expenses`.
- **QC:** `qc_templates`, `qc_template_items`, `quality_checks`, `quality_check_items`.
- **Operations:** `notifications`, `audit_logs`, `business_settings`.
- **Infrastruktur (aditif):** `idempotency_keys`.

## 4. Additive Schema Decisions

Kolom/tabel berikut tidak tercantum eksplisit di PRD tetapi dibutuhkan FR/API. Semua wajib ADR dan migration aditif.

### 4.1 `expenses`

```sql
alter table expenses
  add column status text not null default 'ACTIVE'
    check (status in ('ACTIVE','CANCELLED')),
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references profiles(id),
  add column cancellation_reason text;
```

Alasan: endpoint `POST /expenses/:id/cancel` dan BR-009 (tidak hapus transaksi).

### 4.2 `order_qr_codes`

```sql
alter table order_qr_codes
  add column token_ciphertext text not null;
```

Alasan: `token_hash` tidak dapat dibalik; ciphertext (AES-256-GCM) diperlukan untuk mencetak ulang QR. Token plaintext tidak disimpan.

### 4.3 `quality_checks` & `quality_check_items`

```sql
alter table quality_checks
  add column damage_report text,
  add column stain_report text,
  add column photo_paths text[] not null default '{}';

alter table quality_check_items
  alter column is_passed drop not null,
  add column is_required_snapshot boolean not null default false;
```

Alasan: FR-012 (damage/stain/foto), snapshot required agar perubahan template tidak mengubah QC historis. `is_passed=NULL` berarti belum dinilai.

### 4.4 `profiles`

```sql
alter table profiles
  add column email text not null,
  add column employment_status text not null default 'ACTIVE'
    check (employment_status in ('ACTIVE','INACTIVE','ON_LEAVE'));

create unique index on profiles(lower(email));
```

Alasan: FR-011 membedakan employment status dan account status (`is_active`); email didenormalisasi dari `auth.users` agar daftar/detail karyawan dapat dicari dan dipaginasi tanpa memanggil Admin API per baris. Sinkronkan saat create/update email; backfill dari `auth.users` saat migrasi.

### 4.5 `customers`

```sql
alter table customers
  add column phone_normalized text generated always as
    (regexp_replace(coalesce(phone,''), '[^0-9+]', '', 'g')) stored;
```

Alasan: pencarian telepon konsisten. Normalisasi format Indonesia (`08`/`+62`/`62`) dilakukan di service sebelum query.

### 4.6 `idempotency_keys`

```sql
create table idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  user_id uuid not null references profiles(id),
  endpoint text not null,
  request_hash text not null,
  response_status integer,
  response_body jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (user_id, endpoint, key)
);
```

Alasan: BR-015. Response disimpan untuk mengembalikan hasil awal pada retry dengan key+body sama; body berbeda -> 409.

### 4.7 `quality_checks.status` & `is_passed`

- `status`: `DRAFT`, `PASSED`, `FAILED`.
- `is_passed`: `NULL` (belum), `true`, `false`.
- `inspected_at` diisi saat complete; `inspector_id` adalah user yang menyelesaikan (audit mencatat pembuat dan penyelesai bila berbeda).

### 4.8 `orders.internal_notes`

```sql
alter table public.orders add column if not exists internal_notes text;
```

Alasan: catatan internal operasional dipisahkan dari `notes` pelanggan; hanya dikembalikan ke pemegang `orders.update`/`orders.correct` dan tidak tampil di nota.

### 4.9 Fungsi & RPC Fase 2

- `private.assert_permission(code)`, `private.write_audit(...)`, `private.order_net_paid(order_id)`, `private.payment_status_for_order(order_id)`, `private.build_order_items(...)`.
- `public.generate_order_number(order_date)` — format dari `business_settings` `order.number_format`, tanggal `Asia/Jakarta`, advisory lock per prefix.
- `public.save_customer`, `public.set_customer_status`.
- `public.create_service`, `public.update_service` (menulis `service_price_histories` + audit saat harga berubah), `public.set_service_status`.
- `public.create_order` (order + item snapshot + riwayat + QR + audit + idempotency), `public.update_order`, `public.cancel_order`, `public.recalculate_order`.
- `public.get_customer_stats(customer_id)` — `{total_orders, total_spending, total_paid, last_order_at}` dari order non-`CANCELLED`.
- Semua RPC: `revoke all ... from public`, `grant execute ... to authenticated, service_role`, `SECURITY DEFINER SET search_path = ''`.

### 4.10 Fungsi & RPC Fase 3

- Helper internal: `private.notify_users_with_permission(...)` (notifikasi ke seluruh profil aktif pemegang permission, opsional mengecualikan pelaku), `private.assert_qc_passed(order_id)` (raise `QC_NOT_PASSED` bila belum ada `quality_checks` berstatus `PASSED`), trigger `orders_notify_new` (notifikasi `ORDER_RECEIVED` ke pemegang `workflow.view` kecuali `received_by`).
- `public.transition_order_status(order_id, new_status, notes)` — permission `workflow.transition`; hanya satu langkah maju sesuai urutan, menolak `CANCELLED`, mewajibkan `actual_weight > 0` untuk pesanan kiloan pada `RECEIVED -> SORTING`, QC gate untuk `PACKAGING`/`READY_FOR_PICKUP`/`COMPLETED`; menulis riwayat + audit `order.status.change`; notifikasi `ORDER_READY_FOR_PICKUP` ke pemegang `workflow.view` selain pelaku.
- `public.correct_order_status(order_id, new_status, reason)` — permission `workflow.correct`; alasan wajib, status tujuan harus status workflow valid dan berbeda dari status saat ini, bukan pesanan `CANCELLED`, QC gate berlaku; riwayat mencatat `Koreksi owner: <alasan>`, audit `order.status.correct`.
- `public.resolve_order_qr(token_hash)` — permission `qr.scan`; hanya QR aktif (`revoked_at is null`), audit `order.qr.scan`, mengembalikan `{order_id, order_number, order_status}`.
- `public.rotate_order_qr(order_id, token_hash, token_ciphertext)` — permission `orders.update`; menolak QR yang sudah dicabut, audit `order.qr.rotate`.
- `public.revoke_order_qr(order_id)` — permission `orders.correct`; idempoten, audit `order.qr.revoke` hanya saat pencabutan pertama.
- `public.start_quality_check(order_id)` — permission `qc.perform`; order wajib `QUALITY_CONTROL`, check `PASSED` ditolak `CONFLICT`, check non-`PASSED` direset ke `DRAFT`; template aktif dipilih dengan prioritas `service_id` item pertama pesanan lalu fallback global; item disalin sebagai snapshot (`label_snapshot`, `is_required_snapshot`); audit `qc.start`.
- `public.submit_quality_check(check_id, items, notes, damage_report, stain_report, photo_paths)` — permission `qc.perform`; check `PASSED` ditolak `CONFLICT`; order wajib `QUALITY_CONTROL`; semua item wajib harus terisi; status `FAILED` bila ada item wajib gagal, selain itu `PASSED`; audit `qc.submit`; notifikasi `QC_FAILED` ke `received_by` bila gagal dan berbeda dari pelaku.
- `public.save_qc_template(template_id, name, service_id, is_active, items)` — permission `settings.manage`; insert atau update + ganti item; audit `qc.template.save`.
- `public.generate_order_reminders()` — permission `notifications.view`; membuat `ORDER_DUE_SOON`/`ORDER_OVERDUE` milik pemanggil untuk order aktif dengan `due_date < now() + 24 jam`, maksimal sekali per order per hari `Asia/Jakarta`.
- Semua fungsi di-`revoke all ... from public`, `grant execute ... to authenticated, service_role`, `SECURITY DEFINER SET search_path = ''`.

### 4.11 Fungsi & RPC Fase 4

- Perubahan constraint pada migration `20261223000007_phase4_finance_inventory_rpcs.sql`:
  - `inventory_transactions_quantity_positive` (`quantity > 0`) diganti `inventory_transactions_quantity_nonzero` (`quantity <> 0`) agar `ADJUSTMENT` dapat menyimpan nilai signed.
  - Tambah `inventory_transactions_adjustment_notes`: `transaction_type <> 'ADJUSTMENT'` atau `notes` tidak kosong.
  - Drop `inventory_items_current_stock_non_negative`: stok negatif kini dikendalikan RPC berdasarkan setting `inventory.allow_negative_stock`.
- `private.payment_status_for_order(order_id)` di-replace: menghitung `total`, `net_paid` (`VERIFIED` dikurangi reversal), `gross` (`VERIFIED`), dan `reversed`; hasil `PAID` bila total 0, `REFUNDED` bila `net_paid <= 0` dan ada reversal atas pembayaran verified, `UNPAID` bila `net_paid <= 0`, `PARTIAL` bila `net_paid < total`, selain itu `PAID`.
- `public.generate_payment_number(p_date)` — permission `payments.manage`, advisory lock per tanggal, format `PAY-YYYYMMDD-0001`.
- `public.create_payment(order_id, payment_method, amount, reference_number, notes, idempotency_key, request_hash)` — permission `payments.manage`; idempotency endpoint `/payments`; lock order; tolak order `CANCELLED` (`INVALID_TRANSITION`); validasi nominal, metode, referensi wajib untuk `QRIS`/`BANK_TRANSFER`; tolak overpayment (`OVERPAYMENT`) dengan memperhitungkan pembayaran `VERIFIED` bersih + `PENDING`; `CASH` langsung `VERIFIED` + `received_at`/`verified_by`; digital `PENDING`; update `orders.payment_status`; audit `payment.create`; notifikasi `PAYMENT_PENDING` ke `payments.verify` selain pelaku.
- `public.verify_payment(payment_id)` — permission `payments.verify`; hanya `PENDING` (else `PAYMENT_NOT_EDITABLE`); lock order; tolak order `CANCELLED`; cek overpayment; set `VERIFIED`, `verified_by`, `received_at`; hitung ulang status; audit `payment.verify`; notifikasi `PAYMENT_VERIFIED` ke `payments.view` selain pelaku.
- `public.reject_payment(payment_id, reason)` — permission `payments.verify`; alasan wajib; hanya `PENDING`; set `REJECTED`, tambahkan `Ditolak: <alasan>` ke `notes`; hitung ulang status; audit `payment.reject`; notifikasi `PAYMENT_UNPAID` ke `received_by` bila berbeda dari pelaku.
- `public.reverse_payment(payment_id, amount, reason, idempotency_key, request_hash)` — permission `payments.reverse` (OWNER); idempotency endpoint `/payments/reverse`; alasan & nominal wajib; payment harus `VERIFIED`; nominal <= sisa yang dapat dibalik; insert `payment_reversals` (append-only); hitung ulang status; audit `payment.reverse`; notifikasi `PAYMENT_UNPAID` ke `payments.manage` selain pelaku.
- `public.save_expense(expense_id, category_id, amount, description, expense_date, payment_method, idempotency_key, request_hash)` — insert butuh `expenses.create`, update butuh `expenses.manage`; idempotency opsional saat insert (endpoint `/expenses`); validasi kategori aktif, nominal > 0, deskripsi 1–500, tanggal wajib, metode valid; update menolak `CANCELLED` (`INVALID_TRANSITION`); audit `expense.create`/`expense.update`.
- `public.cancel_expense(expense_id, reason)` — permission `expenses.manage`; alasan wajib; menolak yang sudah `CANCELLED` (`CONFLICT`); set `status`, `cancelled_at`, `cancelled_by`, `cancellation_reason`; audit `expense.cancel`; notifikasi `EXPENSE_CANCELLED` ke `expenses.view` selain pelaku.
- `public.save_inventory_category`, `public.save_supplier` — permission `inventory.manage`; nama kategori unik case-insensitive (`CONFLICT`); audit `inventory_category.*` / `supplier.*`.
- `public.save_inventory_item` — permission `inventory.manage`; validasi nama/satuan/stok minimum/SKU; SKU duplikat `CONFLICT`; item baru mulai stok 0 dan average 0; update tidak menyentuh `current_stock`/`average_purchase_price`; audit `inventory_item.create`/`inventory_item.update`.
- `private.notify_low_stock(item_id, item_name, stock, minimum, actor)` — notifikasi `LOW_STOCK` ke profil aktif pemegang `inventory.view` selain pelaku, dedup notifikasi belum dibaca per item dalam 24 jam.
- `public.record_inventory_transaction(item_id, transaction_type, quantity, unit_cost, reference_type, reference_id, notes)` — permission `inventory.manage`; validasi tipe & quantity (`ADJUSTMENT` signed ≠ 0 + notes wajib; tipe lain > 0); `PURCHASE` wajib `unit_cost`; `reference_type` hanya `order` (order valid & tidak `CANCELLED`); lock item; tolak item nonaktif; cek `NEGATIVE_STOCK` sesuai setting `inventory.allow_negative_stock`; default `unit_cost` `USAGE`/`WASTE` = `average_purchase_price`; update average cost untuk transaksi masuk berbiaya (`old_stock <= 0 -> unit_cost`, selain itu `ROUND_HALF_UP((old_stock*old_avg + qty*unit_cost)/(old_stock+qty))`); insert `inventory_transactions` (signed untuk `ADJUSTMENT`, absolut lainnya); audit `inventory.transaction.create`; panggil `notify_low_stock` bila low stock; return `{transaction_id, inventory_item_id, transaction_type, quantity, unit_cost, current_stock, average_purchase_price, is_low_stock, notified_count}`.
- `public.set_inventory_negative_policy(allow)` — permission `settings.manage` (OWNER); upsert `business_settings` key `inventory.allow_negative_stock`; audit `settings.update`.
- Semua fungsi di-`revoke all ... from public`, `grant execute ... to authenticated, service_role`, `SECURITY DEFINER SET search_path = ''`.

### 4.12 Fungsi & RPC Fase 5

- Helper periode & metrik: `private.jakarta_day_start(date)` (awal hari `Asia/Jakarta` dalam UTC), `private.assert_report_range(start, end, max_days default 366)` (raise `VALIDATION_ERROR` bila terbalik/lebih dari batas), `private.revenue_between(start_ts, end_ts)`, `private.cash_received_between(start_ts, end_ts)` (pembayaran `VERIFIED` `received_at` dalam periode dikurangi reversal `processed_at` dalam periode), `private.expenses_between(start_date, end_date)` (`status = 'ACTIVE'`), `private.receivables_as_of(end_ts)`, `private.inventory_usage_cost_between(start_ts, end_ts)` (`USAGE`/`WASTE`, `quantity * unit_cost`).
- `public.get_dashboard_summary(p_date default null)` — permission `dashboard.view`; KPI hari `p_date` (default hari ini `Asia/Jakarta`): total pesanan, pesanan baru (`RECEIVED`), sedang diproses (`SORTING`–`PACKAGING`), siap diambil, terlambat, omzet, pembayaran diterima, piutang, pengeluaran, estimasi laba bersih. Field finansial `null` tanpa `dashboard.financial.view`.
- `public.get_dashboard_trend(p_start, p_end)` — permission `dashboard.view`; seri harian `{date, order_count, revenue}`; `revenue` `null` tanpa `dashboard.financial.view`.
- `public.report_revenue(p_start, p_end)` — permission `reports.financial.view`; `{revenue, cash_received, outstanding_receivables, expenses, inventory_usage_cost, gross_profit_estimate, net_profit_estimate, daily}`; semua total memakai helper yang sama dengan dashboard.
- `public.report_payments(p_start, p_end)` — permission `reports.financial.view`; agregat verified (berdasarkan `received_at`), pending/rejected (berdasarkan `created_at`), reversal (`processed_at`), `cash_received`, `by_method`, `daily`.
- `public.report_expenses(p_start, p_end)` — permission `reports.financial.view`; total, jumlah, `by_category`, `daily` untuk pengeluaran `ACTIVE`.
- `public.report_orders(p_start, p_end, status, payment_status, service_id, employee_id)` — permission `reports.operational.view`; filter status/payment/layanan/karyawan; `revenue` dan nominal per status `null` tanpa `reports.financial.view`.
- `public.report_inventory(p_start, p_end)` — permission `reports.operational.view`; jumlah item aktif, low stock, `movements`, `low_stock`; `inventory_value`, `usage_cost`, dan `total_cost` pergerakan `null` tanpa `reports.financial.view`.
- `public.report_services(p_start, p_end)` — permission `reports.operational.view`; agregat item/order/quantity/omzet per `service_name_snapshot` + `pricing_type_snapshot`; omzet `null` tanpa `reports.financial.view`.
- `public.report_customers(p_start, p_end)` — permission `reports.operational.view`; pesanan non-batal per pelanggan, total belanja & total terbayar (sampai akhir periode) `null` tanpa `reports.financial.view`.
- `public.report_employees(p_start, p_end)` — permission `reports.operational.view`; aktivitas per profil: pesanan diterima, perubahan status, pemeriksaan QC, pembayaran diverifikasi.
- `public.report_delayed(p_as_of default null)` — permission `reports.operational.view`; order aktif dengan `due_date < cutoff`, `days_overdue`, nominal `null` tanpa `reports.financial.view`.
- `public.log_report_export(p_report_type, p_format, p_filters)` — permission `reports.export`; validasi format `pdf`/`xlsx`; menulis audit `report.export` dengan jenis, format, dan filter.
- Semua fungsi di-`revoke all ... from public`, `grant execute ... to authenticated, service_role`, `SECURITY DEFINER SET search_path = ''`.

### 4.13 Fungsi & RPC Fase 6

- Helper: `private.employee_json(profile)` (jsonb profil karyawan), `private.is_role_owner(role_id)`, `private.active_owner_count(exclude default null)`, `private.upsert_business_setting(key, value, old, updated_by)`.
- `public.create_employee_profile(p_user_id, p_email, p_full_name, p_phone, p_role_id)` — permission `employees.manage`; validasi email/nama/role; tolak profil/email duplikat (`CONFLICT`); insert profil aktif `employment_status = 'ACTIVE'`; audit `employee.created`.
- `public.update_employee(p_profile_id, p_full_name, p_phone, p_role_id, p_employment_status, p_reason default null)` — permission `employees.manage`; validasi nama/role/status (`ACTIVE|INACTIVE|ON_LEAVE`); tolak demote OWNER aktif terakhir (`VALIDATION_ERROR`); audit `employee.updated` (old/new + reason).
- `public.set_employee_status(p_profile_id, p_is_active, p_reason default null)` — permission `employees.manage`; tolak menonaktifkan diri sendiri dan OWNER aktif terakhir; audit `employee.status.change`.
- `public.save_business_settings(p_settings jsonb, p_reason text default null)` — permission `settings.manage`; whitelist key `business.name`, `business.address`, `business.phone`, `business.email`, `order.number_format`, `order.default_due_hours`, `receipt.format`, `notifications.due_soon_hours`, `qc.default_template_id`; key tak dikenal ditolak; validasi & normalisasi per key (`order.number_format` wajib memuat `{SEQ:n}`, `receipt.format` strict `paper|show_logo|show_qr|footer`, template QC harus aktif); upsert tiap key; audit `settings.update` (old_map, new_map, reason).
- `public.set_business_logo_path(p_logo_path)` — permission `settings.manage`; path `null` atau `logo/<acak>.(png|jpg|jpeg|webp)`; upsert `business.logo_path`; audit `settings.update`.
- `public.generate_order_reminders()` (di-replace) — permission `notifications.view`; membaca `notifications.due_soon_hours` (clamp 1–168, default 24); dedup per pemanggil per order per hari `Asia/Jakarta`; return `{due_soon, overdue, hours}`.
- `public.generate_all_order_reminders()` — **hanya `service_role`**; membuat notifikasi `ORDER_DUE_SOON`/`ORDER_OVERDUE` untuk semua profil aktif pemegang `notifications.view` dengan dedup per penerima per order per hari; return `{due_soon, overdue, recipients, hours}`.
- `public.cleanup_expired_idempotency_keys()` — **hanya `service_role`**; menghapus `idempotency_keys` dengan `expires_at < now()`; return `{deleted}`.
- `public.start_quality_check(p_order_id)` (di-replace) — urutan pemilihan template: template spesifik layanan → `qc.default_template_id` aktif → template global tertua.
- Grants: RPC administrasi/settings/reminder user di-grant ke `authenticated, service_role`; RPC cron hanya `service_role`; helper private di-revoke dari public.

## 5. Constraint Penting

- `orders.order_number` UNIQUE; `payments.payment_number` UNIQUE.
- `order_qr_codes.order_id` UNIQUE; `order_qr_codes.token_hash` UNIQUE.
- `quality_checks.order_id` UNIQUE.
- Partial unique index `order_items(order_id) WHERE pricing_type_snapshot = 'PER_KG'` — maksimal satu item kiloan per pesanan (mencegah berat yang sama ditagih berulang).
- `role_permissions(role_id, permission_id)` UNIQUE.
- `business_settings.setting_key` UNIQUE.
- `inventory_items.sku` UNIQUE WHERE `sku IS NOT NULL`.
- `idempotency_keys(user_id, endpoint, key)` UNIQUE.
- CHECK: amount/price/subtotal/total >= 0; discount >= 0; quantity > 0 untuk item; `actual_weight`/`estimated_weight` >= 0; `minimum_quantity` >= 0.
- CHECK status enum.
- `inventory_transactions.quantity <> 0`; `ADJUSTMENT` wajib `notes`; `quantity` signed untuk `ADJUSTMENT` dan absolut untuk tipe lain.
- `inventory_items.current_stock` tidak lagi memiliki CHECK non-negatif di tabel; kebijakan stok negatif dikendalikan setting `inventory.allow_negative_stock` dan divalidasi di `record_inventory_transaction` (`NEGATIVE_STOCK`).
- FK `order_items.service_id` nullable (snapshot tetap ada jika layanan dihapus/nonaktif).
- FK `order_qr_codes.order_id` ON DELETE RESTRICT (order tidak dihapus).
- `payments.order_id` ON DELETE RESTRICT; `payment_reversals.payment_id` ON DELETE RESTRICT.
- `expenses.category_id` RESTRICT; `inventory_transactions.inventory_item_id` RESTRICT.
- `audit_logs` tidak memiliki FK ke entity (polymorphic), `user_id` nullable.

## 6. Index Minimum

```sql
-- profiles & auth
create index on profiles(role_id);
create index on profiles(is_active);

-- customers
create index on customers(phone_normalized);
create index on customers(lower(name));
-- opsional: gin_trgm_ops untuk pencarian nama besar

-- services
create index on services(is_active, category);
create index on service_price_histories(service_id, changed_at desc);

-- orders
create index on orders(customer_id, order_date desc);
create index on orders(order_status, due_date);
create index on orders(payment_status);
create index on orders(order_date desc);
create index on orders(due_date) where order_status not in ('COMPLETED','CANCELLED');

-- order items & history
create index on order_items(order_id);
create index on order_items(service_id);
create unique index on order_items(order_id) where pricing_type_snapshot = 'PER_KG';
create index on order_status_histories(order_id, changed_at desc);

-- payments
create index on payments(order_id);
create index on payments(received_at);
create index on payments(verification_status);
create index on payment_reversals(payment_id);

-- inventory
create index on inventory_items(category_id);
create index on inventory_items(supplier_id);
create index on inventory_items(is_active);
create index on inventory_transactions(inventory_item_id, created_at desc);

-- finance
create index on expenses(expense_date, category_id);
create index on expenses(status);

-- qc
create index on quality_check_items(quality_check_id);

-- notifications & audit
create index on notifications(recipient_id, is_read, created_at desc);
create index on audit_logs(entity_type, entity_id);
create index on audit_logs(created_at desc);
create index on audit_logs(user_id, created_at desc);
```

## 7. RPC & Transaksi

Lihat `docs/ARCHITECTURE.md` §7. Prinsip:

- Lock baris (`FOR UPDATE`) untuk order, payment, inventory item, QC.
- Nomor order/payment memakai advisory lock per tanggal + UNIQUE.
- Semua perubahan penting menulis audit dalam transaksi yang sama.
- RPC mengembalikan DTO yang aman; tidak membocorkan kolom sensitif.
- `SECURITY DEFINER` dengan `search_path = ''`, revoke public, grant terbatas.
- Error RPC berformat `KODE:Pesan` (mis. `VALIDATION_ERROR:...`, `OVERDRAFT` tidak dipakai, `OVERPAYMENT:...`, `INVALID_TRANSITION:...`) dan dipetakan di `src/lib/rpc.ts` (`mapSupabaseError`).
- Idempotency `create_order` disimpan di `idempotency_keys` per `(user_id, '/orders', key)` dengan masa berlaku 24 jam; hash body berbeda -> `CONFLICT`.

## 8. RLS

- Aktifkan RLS untuk semua tabel di schema `public`.
- Helper `private.current_profile_id()`, `private.is_active_user()`, `private.has_permission(code)` bersifat `stable security definer set search_path = ''`.
- `audit_logs`: SELECT hanya OWNER; INSERT melalui RPC/trigger; tidak ada UPDATE/DELETE.
- `order_status_histories`: append-only; SELECT untuk `workflow.view`/`orders.view`, INSERT melalui RPC/trigger, tidak ada UPDATE/DELETE.
- `order_qr_codes`: SELECT untuk `orders.view`; mutasi hanya melalui RPC (`create_order`, `rotate_order_qr`, `revoke_order_qr`).
- `qc_templates`/`qc_template_items`: SELECT untuk `qc.view`, mutasi melalui RPC `save_qc_template` (`settings.manage`).
- `quality_checks`/`quality_check_items`: SELECT untuk `qc.view`; mutasi melalui RPC QC; item hanya dapat dihapus saat `DRAFT` (reset oleh `start_quality_check`).
- `notifications`: user hanya SELECT/UPDATE miliknya (`recipient_id = auth.uid()`); INSERT melalui RPC/trigger/service role, bukan langsung oleh user.
- `payments`: SELECT untuk `payments.view`, INSERT untuk `payments.manage`, UPDATE untuk `payments.verify`; mutasi melalui RPC.
- `payment_reversals`: SELECT untuk `payments.view`, INSERT untuk `payments.reverse`; append-only (tidak ada UPDATE/DELETE).
- `expenses`/`expense_categories`: SELECT untuk `expenses.view`; `expenses` INSERT untuk `expenses.create`, UPDATE untuk `expenses.manage`; mutasi melalui RPC; tidak ada hard delete.
- `inventory_items`/`inventory_transactions`/`inventory_categories`/`suppliers`: SELECT untuk `inventory.view`, mutasi melalui RPC dengan `inventory.manage` (OWNER).
- `profiles`: user dapat membaca profil sendiri; OWNER dapat mengelola semua; update terbatas.
- `customers`, `orders`, `payments`, dll mengikuti permission role; operator hanya field terbatas (field filtering di service/DTO).
- `business_settings`: SELECT sesuai kebutuhan aplikasi; tulis OWNER.
- Storage: bucket `qc-photos` private; `business-assets` public read hanya untuk logo (path `logo/<uuid>.<ext>`), upload/hapus melalui service setelah `settings.manage`.
- Uji RLS dengan JWT role nyata, bukan service role.

## 9. Seed

Seed lokal/test:

- Roles: OWNER, ADMIN, OPERATOR.
- Permissions + role_permissions sesuai matrix `laundryos-auth-rbac`.
- Kategori expense default (Bahan laundry, Listrik, Air, Gaji, Sewa, Perawatan mesin, Transportasi, Lain-lain).
- Kategori inventory default (Detergen, Pewangi, Plastik, Lain-lain).
- Template QC default + 6 item checklist.
- Bucket Storage `qc-photos` (private) belum dibuat oleh migration SQL; buat saat provisioning Supabase (lihat `README.md`).
- Bucket Storage `business-assets` (public read untuk logo) juga belum dibuat oleh migration SQL; buat saat provisioning Supabase (lihat `README.md` dan `docs/RUNBOOK.md`).
- Settings default.
- Jangan seed akun produksi dengan password default.

## 10. Migration Workflow

1. Tulis migration baru; jangan edit yang sudah diterapkan.
2. Uji dari database kosong dan dari versi sebelumnya.
3. Uji rollback/forward-fix.
4. Regenerate `src/types/database.types.ts`.
5. Update `docs/DATABASE.md`, ADR, changelog.
6. Backup sebelum migration produksi; deploy dengan urutan expand -> app -> contract.

## 11. Referensi

- `PRD.md` §7–§8
- `docs/ARCHITECTURE.md`
- `.agents/skills/laundryos-database/SKILL.md`
- `.agents/skills/laundryos-payments-finance/SKILL.md`
- `.agents/skills/laundryos-quality-control/SKILL.md`
- `.agents/skills/laundryos-qr-receipt/SKILL.md`
