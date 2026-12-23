# API LaundryOS

**Status:** Approved  
**Base path:** `/api/v1`  
**Sumber terkait:** `PRD.md` §9–§10, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`

## 1. Prinsip

- Semua endpoint internal memerlukan sesi Supabase aktif dan permission server.
- Route Handler dan Server Action memanggil service layer yang sama.
- Input divalidasi Zod; error dikembalikan dalam envelope konsisten.
- Tidak ada mutasi melalui `GET`.
- Total, harga, status pembayaran, stok, dan transisi workflow dihitung server.
- Operasi tulis sensitif memakai `Idempotency-Key`.

## 2. Response Envelope

Sukses:

```json
{
  "success": true,
  "message": "Pesanan berhasil dibuat.",
  "data": {},
  "meta": null
}
```

Gagal:

```json
{
  "success": false,
  "message": "Validasi gagal.",
  "errors": {
    "items.0.quantity": ["Jumlah harus lebih dari 0."]
  }
}
```

Status HTTP: `200`, `201`, `400` validasi, `401` belum login, `403` tidak berhak, `404` tidak ditemukan, `409` konflik/duplikat, `422` aturan bisnis, `429` rate limit, `500` error internal.

## 3. Autentikasi

| Method | Endpoint | Akses | Keterangan |
|---|---|---|---|
| GET | `/auth/me` | Semua user aktif | Profil, role, permission |
| POST | `/auth/logout` | Semua user aktif | Hapus sesi |
| POST | `/auth/forgot-password` | Publik | Kirim email reset (respons generik) |

Login, reset password, dan refresh sesi memakai Supabase Auth SDK; tidak ada endpoint password kustom.

## 4. Konvensi Query

- `page` default 1; `limit` default 20, maks 100.
- `sort` allowlist `field:asc|desc`.
- `search` dibatasi panjang dan di-escape.
- `start_date`/`end_date` format `YYYY-MM-DD`, ditafsirkan `Asia/Jakarta`; query memakai rentang UTC half-open.
- `meta` list: `{ "page": 1, "limit": 20, "total": 120, "total_pages": 6 }`.

## 5. Idempotency

- Header `Idempotency-Key` wajib untuk `POST /orders`, create payment (`POST /orders/:id/payments`), dan reverse payment (`POST /payments/:id/reverse`); opsional untuk `POST /expenses`. Verify/reject payment adalah transisi status final yang tidak memakai idempotency key (pemanggilan ulang ditolak `PAYMENT_NOT_EDITABLE`). Operasi tulis penting lain sangat dianjurkan memakainya.
- Key disimpan per `user_id + endpoint`; hash body disimpan.
- Key sama + body sama -> response awal dikembalikan, tidak membuat transaksi baru.
- Key sama + body berbeda -> `409`.
- Masa berlaku minimal 24 jam.

## 6. Endpoint & Permission

### 6.1 Dashboard

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/dashboard/summary` | `dashboard.view`; finansial butuh `dashboard.financial.view` |
| GET | `/dashboard/revenue-chart` | `dashboard.financial.view` |
| GET | `/dashboard/order-chart` | `dashboard.view` |
| GET | `/dashboard/recent-orders` | `dashboard.view` |
| GET | `/dashboard/alerts` | `dashboard.view` (filter field sesuai role) |

Query: `start_date`, `end_date`.

### 6.2 Customers

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/customers` | `customers.view` (operator field terbatas) |
| POST | `/customers` | `customers.manage` |
| GET | `/customers/:id` | `customers.view` |
| PATCH | `/customers/:id` | `customers.manage` |
| GET | `/customers/:id/orders` | `customers.view` + `orders.view` |
| PATCH | `/customers/:id/status` | `customers.manage` |

### 6.3 Services

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/services` | `services.view` |
| POST | `/services` | `services.manage` |
| GET | `/services/:id` | `services.view` |
| PATCH | `/services/:id` | `services.manage` |
| PATCH | `/services/:id/status` | `services.manage` |
| GET | `/services/:id/price-history` | `services.view` |

### 6.4 Orders

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/orders` | `orders.view` (field terbatas untuk operator) |
| POST | `/orders` | `orders.create` |
| GET | `/orders/:id` | `orders.view` |
| PATCH | `/orders/:id` | `orders.update` (RECEIVED) / `orders.correct` (setelahnya) |
| POST | `/orders/:id/cancel` | `orders.cancel` |
| POST | `/orders/:id/recalculate` | `orders.recalculate` |
| GET | `/orders/:id/receipt` | `orders.view` + OWNER/ADMIN |
| GET | `/orders/:id/qr` | OWNER/ADMIN |
| POST | `/orders/:id/qr/rotate` | OWNER/ADMIN (ekstensi) |
| POST | `/orders/:id/qr/revoke` | OWNER (ekstensi) |
| GET | `/orders/qr/:token` | `qr.scan` |

List query: `search`, `status`, `payment_status`, `customer_id`, `start_date`, `end_date`, `page`, `limit`, `sort`.

### 6.5 Workflow

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/orders/:id/workflow` | `workflow.view` |
| POST | `/orders/:id/workflow/transition` | `workflow.transition` |
| POST | `/orders/:id/workflow/correct` | `workflow.correct` (OWNER) |
| GET | `/operations/queue` | `workflow.view` |
| GET | `/operations/overdue` | `workflow.view` |
| GET | `/orders/qr/:token` | `qr.scan` |
| POST | `/orders/:id/qr/rotate` | `orders.update` |
| POST | `/orders/:id/qr/revoke` | `orders.correct` (OWNER) |

Transition request:

```json
{
  "new_status": "WASHING",
  "notes": "Proses pencucian dimulai"
}
```

Koreksi owner:

```json
{
  "new_status": "QUALITY_CONTROL",
  "reason": "Salah input status sebelumnya"
}
```

`transition` hanya menerima satu langkah maju sesuai urutan workflow. `correct` memerlukan alasan dan tetap tunduk pada QC gate. Parameter antrean: `scope` (`active|overdue|due_soon|all`, default `active`), `status`, `search`, `page`, `limit`.

### 6.6 Payments

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/orders/:id/payments` | `payments.view` |
| POST | `/orders/:id/payments` | `payments.manage` |
| POST | `/payments/:id/verify` | `payments.verify` |
| POST | `/payments/:id/reject` | `payments.verify` (ekstensi) |
| POST | `/payments/:id/reverse` | `payments.reverse` (OWNER) |
| GET | `/payments` | `payments.view` |

Create payment request (`Idempotency-Key` wajib):

```json
{
  "payment_method": "QRIS",
  "amount": 50000,
  "reference_number": "QR-REFERENCE-001",
  "notes": "Pembayaran pelanggan"
}
```

Reversal request:

```json
{
  "amount": 25000,
  "reason": "Pembayaran ganda"
}
```

### 6.7 Inventory

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/inventory` | `inventory.view` |
| POST | `/inventory` | `inventory.manage` |
| GET | `/inventory/:id` | `inventory.view` |
| PATCH | `/inventory/:id` | `inventory.manage` (tidak mengubah stok) |
| POST | `/inventory/:id/transactions` | `inventory.manage` |
| GET | `/inventory/:id/history` | `inventory.view` |
| GET | `/inventory/alerts` | `inventory.view` |
| GET/POST/PATCH | `/inventory/categories` (ekstensi) | `inventory.manage` untuk mutasi |
| GET/POST/PATCH | `/inventory/suppliers` (ekstensi) | `inventory.manage` untuk mutasi |
| GET/PATCH | `/inventory/policy` (ekstensi) | `inventory.view` untuk GET, `settings.manage` (OWNER) untuk PATCH |

`PATCH /inventory/categories` dan `PATCH /inventory/suppliers` menerima `id` di body. `PATCH /inventory/policy` menerima `{ "allow": true | false }`.

Transaction request:

```json
{
  "transaction_type": "PURCHASE",
  "quantity": 10,
  "unit_cost": 25000,
  "notes": "Pembelian deterjen"
}
```

`ADJUSTMENT` memakai `quantity` signed (boleh negatif) dan `notes` wajib.

### 6.8 Expenses

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/expenses` | `expenses.view` |
| POST | `/expenses` | `expenses.create` |
| GET | `/expenses/:id` | `expenses.view` |
| PATCH | `/expenses/:id` | `expenses.manage` (OWNER) |
| POST | `/expenses/:id/cancel` | `expenses.manage` (OWNER) |

### 6.9 Quality Control

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/orders/:id/qc` | `qc.view` |
| POST | `/orders/:id/qc` | `qc.perform` |
| GET | `/qc/:id` | `qc.view` |
| PATCH | `/qc/:id` | `qc.perform` |
| POST | `/qc/:id/complete` | `qc.perform` |
| POST | `/qc/:id/photos` | `qc.perform` (multipart `file`, JPG/PNG/WEBP maks 5 MB) |
| GET | `/qc/photos/sign?path=...` | `qc.view` (signed URL 300 detik) |
| GET | `/qc/templates` | `qc.view` |
| POST/PATCH | `/qc/templates` (ekstensi) | `settings.manage` (OWNER) |

`POST /orders/:id/qc` memulai/reset pemeriksaan QC ke status `DRAFT` dengan snapshot item template. `POST /qc/:id/complete` mengirim hasil item (`items: [{ id, is_passed, notes? }]`), catatan, laporan kerusakan/noda, dan `photo_paths`; semua item wajib harus terisi.

### 6.10 Employees

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/employees` | `employees.view` |
| POST | `/employees` | `employees.manage` |
| GET | `/employees/:id` | `employees.view` |
| PATCH | `/employees/:id` | `employees.manage` |
| PATCH | `/employees/:id/status` | `employees.manage` |
| GET | `/employees/:id/activity` | `employees.view` |
| POST | `/employees/:id/reset-password` (ekstensi) | `employees.manage` |

- `POST /employees` menerima `{ email, full_name, phone?, role_id }`. Akun Auth dibuat lewat Admin API tanpa password default (`email_confirm: true`); karyawan menetapkan password melalui tautan reset password. Bila pembuatan profil gagal, akun Auth dikompensasi dihapus.
- `PATCH /employees/:id` menerima `{ full_name, phone?, role_id, employment_status, reason? }`; menolak demote OWNER aktif terakhir. `PATCH /employees/:id/status` menerima `{ is_active, reason? }`; menolak menonaktifkan diri sendiri dan OWNER aktif terakhir.
- `GET /employees`: filter `search` (nama/email/telepon), `role_id`, `is_active` (`true|false`), `employment_status` (`ACTIVE|INACTIVE|ON_LEAVE`), `page`, `limit`.
- `GET /employees/:id/activity`: filter `start_date`, `end_date`, `page`, `limit`; respons `{ items: audit_logs, summary: { orders_received, status_changes, completed_orders, qc_submissions, payments_verified } }` + `meta`.
- `POST /employees/:id/reset-password` mengirim email reset password; respons generik `{ sent: true }`.

### 6.11 Reports

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/dashboard` (ekstensi) | `dashboard.view` (field finansial butuh `dashboard.financial.view`) |
| GET | `/reports/:type` | `reports.operational.view` atau `reports.financial.view` sesuai jenis |
| GET | `/reports/:type/export?format=pdf\|xlsx` | `reports.export` + permission jenis laporan |

Jenis laporan (`:type`): `orders`, `inventory`, `services`, `customers`, `employees`, `delayed` (operasional); `revenue`, `payments`, `expenses` (finansial, OWNER). Parameter query: `start_date`, `end_date` (`YYYY-MM-DD`, `Asia/Jakarta`, default bulan berjalan), `status`, `payment_status`, `service_id`, `employee_id` (untuk `orders`). Rentang maksimum 366 hari. Respons berupa `ReportView` ternormalisasi: `{ type, title, period, generatedAt, includeFinancial, filters, kpis, tables, chart? }`.

### 6.12 Ekstensi Operasional

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/notifications` | `notifications.view` (milik sendiri) |
| PATCH | `/notifications/:id/read` | pemilik notifikasi |
| POST | `/notifications/read-all` | pemilik notifikasi |
| POST | `/notifications/generate-reminders` | `notifications.view` (membuat pengingat jatuh tempo milik pemanggil) |
| GET | `/audit-logs` | `audit.view` (OWNER) |
| GET | `/settings` | `settings.view` (OWNER) |
| PATCH | `/settings` | `settings.manage` (OWNER) |
| POST | `/settings/logo` | `settings.manage` (OWNER) (multipart `file`, PNG/JPEG/WebP maks 1 MB) |
| DELETE | `/settings/logo` | `settings.manage` (OWNER) |
| POST | `/ai/chat` | `ai.use` (opsional pasca-MVP) |
| GET | `/health` | Publik terbatas (status, environment, waktu; tanpa detail) |
| GET/POST | `/api/cron/reminders` | `Authorization: Bearer <CRON_SECRET>` (server) |

- `PATCH /settings` menerima `{ settings: { "<key>": value, ... }, reason? }`. Key yang diizinkan: `business.name`, `business.address`, `business.phone`, `business.email`, `order.number_format`, `order.default_due_hours`, `receipt.format`, `notifications.due_soon_hours`, `qc.default_template_id`. Key tak dikenal ditolak `400 VALIDATION_ERROR`. Respons `{ settings, updated }`.
- `POST /settings/logo` mengunggah logo ke bucket `business-assets` dengan path `logo/<uuid>.<ext>` setelah validasi MIME + magic bytes; SVG ditolak. `DELETE /settings/logo` mengosongkan `business.logo_path` dan menghapus objek lama best-effort.
- `/api/cron/reminders` menjalankan RPC `generate_all_order_reminders` dan `cleanup_expired_idempotency_keys` (hanya `service_role`), idempotent, rate limit 30/menit, dan mencatat ringkasan hasil ke log JSON terstruktur.
- `/api/health` dan `/api/cron/*` dikecualikan dari redirect sesi di `proxy.ts`.

## 7. Error Domain Umum

| Kode | HTTP | Kapan |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Zod gagal |
| `UNAUTHENTICATED` | 401 | Tidak ada sesi valid |
| `ACCOUNT_INACTIVE` | 403 | Profil nonaktif |
| `FORBIDDEN` | 403 | Permission tidak cukup |
| `NOT_FOUND` | 404 | Resource tidak ada/tidak boleh diketahui |
| `CONFLICT` | 409 | Duplikat/idempotency body berbeda |
| `INVALID_TRANSITION` | 422 | Transisi workflow tidak sah |
| `QC_NOT_PASSED` | 422 | Gate QC belum lulus |
| `OVERPAYMENT` | 422 | Total bayar melebihi tagihan |
| `NEGATIVE_STOCK` | 422 | Stok akan negatif |
| `PAYMENT_NOT_EDITABLE` | 422 | Pembayaran verified tidak dapat diubah |
| `RATE_LIMITED` | 429 | Terlalu banyak request |
| `INTERNAL_ERROR` | 500 | Error tak terduga |

## 8. Catatan Implementasi

- Endpoint ekstensi ditandai "(ekstensi)" dan wajib tercatat di changelog.
- Response error tidak boleh memuat SQL, stack, atau nama constraint.
- Semua endpoint list wajib pagination; endpoint export wajib batas rentang.
- Detail format request/response per domain: lihat skill terkait dan `docs/ARCHITECTURE.md`.
- Endpoint Fase 2 yang sudah diimplementasikan di `src/app/api/v1/`: customers (`GET/POST /customers`, `GET/PATCH /customers/:id`, `GET /customers/:id/orders`, `PATCH /customers/:id/status`), services (`GET/POST /services`, `GET/PATCH /services/:id`, `PATCH /services/:id/status`, `GET /services/:id/price-history`), orders (`GET/POST /orders` dengan header `Idempotency-Key` wajib, `GET/PATCH /orders/:id`, `POST /orders/:id/cancel`, `POST /orders/:id/recalculate`, `GET /orders/:id/receipt`, `GET /orders/:id/qr`).
- Daftar pelanggan: `search`, `is_active`, `sort` (`name|created_at:asc|desc`), `page`, `limit`.
- Daftar layanan: `search`, `is_active`, `category`, `pricing_type`, `sort` (`name|current_price|created_at`), `page`, `limit`.
- Request `POST /orders` / `PATCH /orders/:id` memakai `items: [{ service_id, quantity, notes? }]`; `quantity` untuk `PER_KG` wajib sama dengan `actual_weight` atau `estimated_weight`.
- Receipt dan QR membutuhkan `orders.view` + `payments.view`; operator tidak menerima field finansial dari service.
- Respons error memakai envelope `{ success: false, message, errors? }`; sukses `{ success: true, message, data, meta? }`.
- Endpoint Fase 3 yang sudah diimplementasikan: workflow (`GET /orders/:id/workflow`, `POST /orders/:id/workflow/transition`, `POST /orders/:id/workflow/correct`), antrean (`GET /operations/queue`, `GET /operations/overdue`), QR (`GET /orders/qr/:token`, `POST /orders/:id/qr/rotate`, `POST /orders/:id/qr/revoke`), QC (`GET/POST /orders/:id/qc`, `GET/PATCH /qc/:id`, `POST /qc/:id/complete`, `POST /qc/:id/photos`, `GET /qc/photos/sign`, `GET/POST/PATCH /qc/templates`), notifikasi (`GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `POST /notifications/generate-reminders`).
- Resolve QR menerima token mentah atau URL berisi `?token=`; service mengekstrak lalu menghitung hash SHA-256 sebelum memanggil RPC. Respons hanya memuat `order_id`, `order_number`, dan `order_status`.
- Foto QC diunggah ke bucket private `qc-photos` dengan path `checks/<check_id>/<uuid>.<ext>`; akses baca melalui signed URL berumur 300 detik.
- Notifikasi hanya dapat dibaca/diubah milik `recipient_id = auth.uid()`; pembuatan notifikasi terjadi di RPC/trigger.
- Endpoint Fase 4 yang sudah diimplementasikan: pembayaran (`GET/POST /orders/:id/payments`, `GET /payments`, `POST /payments/:id/verify`, `POST /payments/:id/reject`, `POST /payments/:id/reverse`), pengeluaran (`GET/POST /expenses`, `GET/PATCH /expenses/:id`, `POST /expenses/:id/cancel`), inventaris (`GET/POST /inventory`, `GET/PATCH /inventory/:id`, `POST /inventory/:id/transactions`, `GET /inventory/:id/history`, `GET /inventory/alerts`, `GET/POST/PATCH /inventory/categories`, `GET/POST/PATCH /inventory/suppliers`, `GET/PATCH /inventory/policy`).
- Daftar pembayaran: filter `payment_method`, `verification_status`, `order_id`, `customer_id`, `start_date`, `end_date`, `search` (nomor pembayaran/referensi), `page`, `limit`. Daftar pengeluaran: `category_id`, `status`, `start_date`, `end_date`, `search` (deskripsi), `page`, `limit`. Daftar inventaris: `category_id`, `is_active`, `search` (nama/SKU), `page`, `limit`.
- `POST /orders/:id/payments` memerlukan `Idempotency-Key`; `CASH` langsung `VERIFIED`, `QRIS`/`BANK_TRANSFER` `PENDING` dengan `reference_number` wajib. Overpayment ditolak `422 OVERPAYMENT`. `POST /payments/:id/reverse` memerlukan `Idempotency-Key` dan hanya untuk OWNER (`payments.reverse`).
- `POST /inventory/:id/transactions` menerima `{ transaction_type, quantity, unit_cost?, reference_type?, reference_id?, notes? }`; `ADJUSTMENT` memakai `quantity` signed dan `notes` wajib; `PURCHASE` wajib `unit_cost`; `USAGE`/`WASTE` memakai `average_purchase_price` bila `unit_cost` kosong. `PATCH /inventory/:id` tidak mengubah stok maupun average cost.
- Respons transaksi inventaris memuat `{ transaction_id, inventory_item_id, transaction_type, quantity, unit_cost, current_stock, average_purchase_price, is_low_stock, notified_count }`.
- Endpoint Fase 5 yang sudah diimplementasikan: `GET /dashboard`, `GET /reports/:type`, `GET /reports/:type/export`, `GET /audit-logs`.
- Ekspor laporan mengembalikan file attachment (`Content-Disposition: attachment`) dengan nama `laporan-<jenis>-<start>_<end>.<pdf|xlsx>`, memakai `ReportView` yang sama dengan tampilan, mencatat audit `report.export` lewat RPC `log_report_export`, dan dibatasi rate limit 10 permintaan/menit per user. Rentang maksimum 366 hari.
- PDF dibuat dengan `pdfkit` (font standar Helvetica, header bisnis, periode, filter, waktu cetak, nomor halaman). XLSX dibuat sebagai OOXML minimal (sheet `Ringkasan` + satu sheet per tabel, angka bertipe number, string `inlineStr`, tanpa formula) menggunakan `fflate`.
- Daftar audit log (`GET /audit-logs`): filter `search` (aksi/jenis entitas), `action`, `entity_type`, `user_id`, `start_date`, `end_date`, `page`, `limit`; hanya OWNER (`audit.view`).
- Dashboard mengembalikan `{ today, summary, trend, includeFinancial, canViewPayments, canViewInventory, recentOrders, dueSoon, unpaid, lowStock, servicePerformance, expenseBreakdown }` dengan field finansial/omzet `null` bila role tidak berhak.
- Endpoint Fase 6 yang sudah diimplementasikan: `GET/POST /api/v1/employees`, `GET/PATCH /api/v1/employees/:id`, `PATCH /api/v1/employees/:id/status`, `GET /api/v1/employees/:id/activity`, `POST /api/v1/employees/:id/reset-password`, `GET/PATCH /api/v1/settings`, `POST/DELETE /api/v1/settings/logo`, `GET /api/health`, `GET/POST /api/cron/reminders`.
- Mutasi `/api/v1/*` dengan header `Origin` lintas host ditolak `403` di `proxy.ts`. Rate limit in-memory: pembuatan pembayaran 30/menit, verifikasi/penolakan 60/menit, reversal 10/menit, resolve QR 60/menit, upload foto QC 30/menit, upload logo 10/menit, ekspor laporan 10/menit, pembuatan karyawan 10/menit, reset password 10/menit, cron 30/menit (per instance).
- `getSettings()` di-cache per request; perubahan settings berlaku untuk data baru tanpa mengubah data historis. Nota memakai `receipt.format`; QC memprioritaskan `qc.default_template_id`; pengingat jatuh tempo memakai `notifications.due_soon_hours`.
- Header keamanan global: CSP (origin Supabase terkonfigurasi), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, dan HSTS di production.

## 9. Referensi

- `.agents/skills/laundryos-api/SKILL.md`
- `.agents/skills/laundryos-auth-rbac/SKILL.md`
- `.agents/skills/laundryos-order-pricing/SKILL.md`
- `.agents/skills/laundryos-payments-finance/SKILL.md`
- `.agents/skills/laundryos-workflow/SKILL.md`
- `.agents/skills/laundryos-dashboard-reports/SKILL.md`
