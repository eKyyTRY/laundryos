# PRD — LaundryOS

**Product:** LaundryOS  
**Product Type:** Web-Based Laundry Management System  
**Version:** 1.0.0  
**Status:** Final Specification — Ready for Development  
**Architecture:** Single Business / Single Outlet  
**Platform:** Responsive Web Application  
**Primary Language:** Bahasa Indonesia

> Dokumen ini adalah sumber kebenaran produk. Skill, agent, dan dokumentasi teknis tidak boleh menambah fitur yang bertentangan dengan dokumen ini. Keputusan implementasi tambahan wajib dicatat sebagai ADR dan tidak boleh mengubah scope tanpa persetujuan Product Manager dan System Architect.

---

## 1. PRODUCT OVERVIEW

### 1.1 Product Description

LaundryOS adalah sistem manajemen operasional laundry berbasis web yang dirancang untuk membantu pemilik bisnis laundry mengelola seluruh aktivitas bisnis secara terintegrasi.

Sistem mencakup pengelolaan pesanan, pelanggan, layanan, proses pencucian, pembayaran, inventaris, karyawan, pengeluaran, dan laporan keuangan.

LaundryOS berfokus pada digitalisasi operasional internal sehingga pemilik dapat memantau kondisi bisnis secara real-time dan mengurangi ketergantungan pada pencatatan manual.

### 1.2 Product Vision

Menjadi sistem manajemen laundry yang membantu bisnis laundry menjalankan operasional secara lebih terstruktur, transparan, efisien, dan terukur.

**Product Vision:** Manage Smarter, Clean Better.

### 1.3 Product Objectives

1. Mendigitalisasi seluruh pencatatan pesanan laundry.
2. Meminimalkan kesalahan transaksi dan pencatatan.
3. Mempermudah pemantauan proses pengerjaan pakaian.
4. Mengontrol penggunaan bahan operasional.
5. Mempermudah pengelolaan karyawan.
6. Menyediakan pencatatan keuangan yang terstruktur.
7. Memberikan informasi bisnis melalui dashboard dan laporan.
8. Menyediakan riwayat aktivitas yang dapat diaudit.

### 1.4 Business Model

LaundryOS dikembangkan untuk satu bisnis laundry dengan satu outlet.

Sistem tidak menggunakan arsitektur multi-tenant dan tidak menyediakan registrasi bisnis baru.

Seluruh data transaksi, pelanggan, karyawan, inventaris, dan keuangan berada dalam satu lingkungan bisnis.

---

## 2. SCOPE DAN BATASAN PRODUK

### 2.1 In Scope

- Authentication dan authorization.
- Dashboard owner.
- Manajemen pesanan.
- Laundry kiloan dan satuan.
- Manajemen layanan dan harga.
- Manajemen pelanggan.
- Laundry workflow tracking.
- QR Code pesanan.
- Pembayaran tunai dan digital.
- Manajemen pengeluaran.
- Manajemen inventaris.
- Manajemen karyawan.
- Quality Control.
- Laporan operasional.
- Laporan keuangan.
- Notifikasi internal.
- Audit log.
- Pengaturan bisnis.

### 2.2 Out of Scope

Fitur berikut tidak termasuk versi pertama:

- Registrasi pelanggan secara mandiri.
- Customer-facing mobile application.
- Online laundry booking.
- Pickup dan delivery.
- GPS tracking.
- Multi-outlet dan multi-tenant.
- Integrasi marketplace.
- AI chatbot.
- Prediksi berbasis machine learning.
- IoT mesin laundry.
- Payroll otomatis.
- Payment gateway otomatis.

### 2.3 Business Assumptions

1. Pelanggan datang langsung ke outlet.
2. Admin atau kasir membuat pesanan.
3. Berat aktual dicatat ketika pakaian ditimbang.
4. Harga layanan dapat diubah oleh owner.
5. Pembayaran dapat dilakukan secara tunai atau digital.
6. Pembayaran digital pada MVP diverifikasi secara manual.
7. Operator memperbarui status pengerjaan.
8. Setiap pesanan memiliki nomor unik dan QR Code.
9. Owner memiliki akses penuh terhadap sistem.
10. Sistem menggunakan zona waktu Asia/Jakarta.

---

## 3. USER ROLES DAN ACCESS CONTROL

### 3.1 Role Definition

#### OWNER

Pemilik bisnis dengan hak akses penuh.

Permissions:
- Melihat seluruh dashboard.
- Mengelola pengguna dan karyawan.
- Mengelola layanan dan harga.
- Mengelola seluruh pesanan.
- Melihat seluruh transaksi.
- Mengelola keuangan.
- Mengelola inventaris.
- Mengakses laporan.
- Mengakses audit log.
- Mengubah pengaturan sistem.

#### ADMIN / KASIR

Bertanggung jawab atas penerimaan pelanggan dan transaksi.

Permissions:
- Membuat pesanan.
- Mengelola data pelanggan.
- Mengubah detail pesanan sebelum diproses sesuai kebijakan.
- Menginput berat aktual.
- Mengelola pembayaran.
- Mencetak nota.
- Melihat status pesanan.
- Mengonfirmasi penyerahan pakaian.

Admin tidak dapat mengubah pengaturan kritis keuangan dan hak akses owner.

#### OPERATOR

Bertanggung jawab atas proses pengerjaan laundry.

Permissions:
- Melihat daftar pekerjaan.
- Melihat detail pesanan yang diperlukan.
- Memperbarui tahapan laundry.
- Melakukan checklist Quality Control jika diberikan kewenangan.
- Menambahkan catatan pengerjaan.
- Memindai QR Code pesanan.

Operator tidak dapat mengakses laporan keuangan dan pengaturan bisnis.

### 3.2 Permission Matrix

| Module | Owner | Admin | Operator |
|---|---|---|---|
| Dashboard | Full | Operational | Operational |
| Orders | Full | Create/Update | View |
| Customers | Full | Full | Limited |
| Services | Full | View | View |
| Workflow | Full | Update | Update |
| Payments | Full | Manage | No |
| Expenses | Full | Limited | No |
| Inventory | Full | View | View |
| Employees | Full | No | No |
| Quality Control | Full | Update | Update |
| Reports | Full | Limited | No |
| Settings | Full | No | No |
| Audit Logs | Full | No | No |

Seluruh permission harus diverifikasi di server. Menyembunyikan menu di frontend tidak dianggap sebagai pengamanan akses.

---

## 4. FUNCTIONAL REQUIREMENTS

### 4.1 Authentication & Authorization — FR-001

Sistem harus menyediakan login menggunakan email dan password.

Requirements:
- Login.
- Logout.
- Session management.
- Password reset.
- Password hashing melalui Supabase Auth.
- Role-based access control.
- Account activation/deactivation.
- Proteksi route.
- Server-side permission validation.

Karyawan tidak dapat membuat akun sendiri. Akun dibuat oleh owner.

### 4.2 Dashboard Management — FR-002

Dashboard menampilkan ringkasan bisnis.

KPI:
- Total pesanan hari ini.
- Pesanan baru.
- Pesanan sedang diproses.
- Pesanan siap diambil.
- Pesanan terlambat.
- Omzet hari ini.
- Pembayaran yang diterima.
- Piutang pesanan.
- Pengeluaran hari ini.
- Estimasi laba.

Charts:
- Grafik pendapatan.
- Grafik jumlah pesanan.
- Grafik performa layanan.
- Grafik pengeluaran.

Additional widgets:
- Pesanan terbaru.
- Pesanan mendekati deadline.
- Aktivitas karyawan.
- Stok hampir habis.
- Transaksi belum lunas.

Semua data dashboard harus berasal dari database aktual.

### 4.3 Order Management — FR-003

Admin dapat membuat dan mengelola pesanan.

Order information:
- Order number.
- Customer.
- Order date.
- Received by.
- Service items.
- Estimated weight.
- Actual weight.
- Quantity.
- Unit price.
- Additional charges.
- Discount.
- Subtotal.
- Total amount.
- Payment status.
- Due date.
- Special instructions.
- Internal notes.

Order type:
- Kiloan.
- Satuan.

Satu pesanan dapat memiliki beberapa item layanan.

Contoh:

Order #LDR-20261223-0001

| Item | Type | Quantity | Price |
|---|---|---:|---:|
| Cuci Komplit | Kiloan | 5 kg | Rp35.000 |
| Bed Cover | Satuan | 2 pcs | Rp40.000 |

Total: Rp75.000.

Perhitungan harga:

Kiloan:
`subtotal = actual_weight × price_per_kg`

Satuan:
`subtotal = quantity × unit_price`

Total:
`total = subtotal + additional_charges - discount`

Pembulatan harga mengikuti kebijakan bisnis.

Ketentuan:
- Estimasi berat tidak boleh digunakan sebagai tagihan akhir jika berat aktual sudah tersedia.
- Perubahan harga layanan tidak boleh mengubah harga historis pesanan.
- Detail harga harus disimpan sebagai snapshot di order_items.
- Pesanan yang telah diproses tidak dapat diedit sembarangan.
- Pembatalan harus menyertakan alasan.

### 4.4 Service Management — FR-004

Owner dapat mengelola layanan laundry.

Service attributes:
- Service name.
- Service category.
- Pricing type.
- Price.
- Minimum quantity.
- Estimated duration.
- Description.
- Active status.

Pricing type:
- Per kilogram.
- Per item.
- Fixed price.

Owner dapat:
- Membuat layanan.
- Mengubah layanan.
- Menonaktifkan layanan.
- Mengubah harga.
- Melihat histori harga.

Layanan yang sudah digunakan transaksi tidak boleh dihapus secara permanen.

### 4.5 Customer Management — FR-005

Data pelanggan:
- Customer name.
- Phone number.
- Address (optional).
- Notes.
- Created date.
- Customer status.

Fitur:
- Create customer.
- Update customer.
- Search customer.
- Customer transaction history.
- Total spending.
- Order frequency.
- Customer detail.

Nomor telepon dapat digunakan sebagai identitas pencarian pelanggan.

### 4.6 Laundry Workflow — FR-006

Sistem harus menyediakan proses operasional terstruktur.

Workflow:

1. RECEIVED
2. SORTING
3. WASHING
4. DRYING
5. IRONING
6. QUALITY_CONTROL
7. PACKAGING
8. READY_FOR_PICKUP
9. COMPLETED

Status tambahan:
- CANCELLED.

Aturan:
- Perubahan status harus mengikuti urutan workflow.
- Setiap perubahan dicatat.
- Status sebelumnya disimpan.
- Status berikutnya disimpan.
- Pengguna yang mengubah status dicatat.
- Waktu perubahan dicatat.
- Catatan tambahan bersifat opsional.
- Pesanan tidak bisa langsung COMPLETED sebelum READY_FOR_PICKUP.
- Pesanan tidak dapat READY_FOR_PICKUP sebelum QC lolos.

Owner dapat melakukan koreksi status dengan alasan dan audit log.

### 4.7 QR Code Management — FR-007

Setiap pesanan memiliki QR Code unik.

QR Code berisi identifier atau token acak yang mengarah ke halaman internal detail pesanan.

Fitur:
- Generate QR otomatis.
- Cetak QR.
- Scan QR.
- Cari pesanan melalui QR.
- Menampilkan detail pesanan.
- Memperbarui status berdasarkan permission.

QR Code tidak boleh berisi informasi pribadi pelanggan atau data pembayaran secara langsung.

Token QR harus sulit ditebak dan hanya dapat digunakan melalui sesi pengguna yang terautentikasi.

### 4.8 Payment Management — FR-008

Metode pembayaran:
- CASH.
- QRIS.
- BANK_TRANSFER.

Payment status:
- UNPAID.
- PARTIAL.
- PAID.
- REFUNDED.

Payment attributes:
- Payment number.
- Order.
- Payment method.
- Amount.
- Payment date.
- Verified by.
- Reference number.
- Notes.

Ketentuan:
- Satu pesanan dapat memiliki beberapa pembayaran.
- Total pembayaran tidak boleh melebihi tagihan tanpa mekanisme refund atau kredit yang eksplisit.
- Pembayaran digital harus diverifikasi admin atau owner.
- Pembayaran yang sudah diverifikasi tidak boleh diubah langsung.
- Koreksi pembayaran dilakukan melalui reversal atau refund dengan alasan.
- Status pembayaran dihitung berdasarkan total pembayaran yang sah.

### 4.9 Inventory Management — FR-009

Inventory attributes:
- Item name.
- SKU.
- Category.
- Unit.
- Current stock.
- Minimum stock.
- Purchase price.
- Supplier.
- Active status.

Inventory transaction:
- STOCK_IN.
- STOCK_OUT.
- ADJUSTMENT.
- PURCHASE.
- USAGE.
- WASTE.

Fitur:
- Tambah bahan.
- Pengadaan bahan.
- Pengurangan stok.
- Penyesuaian stok.
- Riwayat stok.
- Minimum stock alert.
- Supplier management.

Setiap perubahan stok harus menghasilkan inventory transaction.

Current stock tidak boleh diedit tanpa mencatat transaksi penyesuaian.

### 4.10 Financial Management — FR-010

Sistem harus mencatat kondisi keuangan bisnis.

Income:
- Pembayaran pesanan.

Expense:
- Bahan laundry.
- Listrik.
- Air.
- Gaji.
- Sewa.
- Perawatan mesin.
- Transportasi.
- Pengeluaran lain.

Financial reports:
- Revenue.
- Cash received.
- Outstanding receivables.
- Expenses.
- Gross profit estimate.
- Net profit estimate.

Perbedaan:
- Revenue: nilai penjualan pesanan yang diakui sesuai kebijakan pencatatan.
- Cash received: pembayaran yang benar-benar diterima.
- Receivables: tagihan yang belum dibayar.
- Expenses: biaya yang dicatat.
- Net profit estimate: revenue dikurangi expense yang tercatat.

MVP menggunakan pencatatan keuangan berbasis transaksi operasional, bukan sistem akuntansi double-entry penuh.

### 4.11 Employee Management — FR-011

Fitur:
- Tambah karyawan.
- Edit data karyawan.
- Assign role.
- Activate/deactivate account.
- Riwayat aktivitas.
- Daftar pekerjaan.
- Rekap pekerjaan selesai.

Data:
- Name.
- Email.
- Phone.
- Role.
- Employment status.
- Account status.

### 4.12 Quality Control — FR-012

QC wajib dilakukan sebelum pesanan dinyatakan siap diambil.

Checklist:
- Jumlah pakaian sesuai.
- Pakaian sudah bersih.
- Pakaian sudah kering.
- Pakaian sudah disetrika jika termasuk layanan.
- Tidak ada pakaian tertukar.
- Pengemasan selesai.

Additional:
- QC notes.
- Damage report.
- Stain report.
- Photo documentation.
- Inspector.
- Inspection timestamp.

Checklist dapat disesuaikan oleh owner.

### 4.13 Reports & Analytics — FR-013

Laporan:
- Daily orders.
- Monthly orders.
- Revenue reports.
- Payment reports.
- Expense reports.
- Inventory reports.
- Service performance.
- Customer performance.
- Employee productivity.
- Delayed orders.

Export:
- PDF.
- XLSX.

Filter:
- Date range.
- Order status.
- Payment status.
- Service category.
- Employee.

### 4.14 Notification Center — FR-014

Notifikasi internal:
- Pesanan baru.
- Pesanan mendekati deadline.
- Pesanan terlambat.
- Pesanan siap diambil.
- Stok minimum.
- Pembayaran belum lunas.
- Aktivitas penting.

Notifikasi harus menyimpan:
- Recipient.
- Type.
- Title.
- Message.
- Related entity.
- Read status.
- Created date.

### 4.15 Business Settings — FR-015

Pengaturan:
- Business name.
- Logo.
- Address.
- Phone.
- Email.
- Timezone.
- Currency.
- Receipt format.
- Order number format.
- Default due date.
- QC checklist.
- Business operational preferences.

Currency default: IDR.

Timezone default: Asia/Jakarta.

---

## 5. BUSINESS RULES

| ID | Business Rule |
|---|---|
| BR-001 | Order number harus unik |
| BR-002 | Harga transaksi menggunakan price snapshot |
| BR-003 | Tagihan kiloan menggunakan berat aktual |
| BR-004 | Semua perubahan status dicatat |
| BR-005 | Semua pembayaran memiliki referensi transaksi |
| BR-006 | QC wajib lolos sebelum ready for pickup |
| BR-007 | Pembatalan wajib memiliki alasan |
| BR-008 | Perubahan stok harus menghasilkan inventory transaction |
| BR-009 | Transaksi keuangan tidak boleh dihapus sembarangan |
| BR-010 | Semua waktu disimpan dalam UTC dan ditampilkan dalam Asia/Jakarta |
| BR-011 | Semua operasi sensitif memerlukan server-side authorization |
| BR-012 | Data pesanan historis tidak berubah akibat perubahan harga layanan |
| BR-013 | Pesanan yang sudah selesai hanya dapat dikoreksi melalui mekanisme khusus |
| BR-014 | Pembayaran digital harus diverifikasi secara manual pada MVP |
| BR-015 | Semua transaksi penting harus aman dari duplikasi request |

---

## 6. TECHNICAL ARCHITECTURE

### 6.1 Technology Stack

**Frontend**
- Next.js App Router.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Lucide Icons.
- React Hook Form.
- Zod.
- TanStack Table.
- Recharts.

**Backend**
- Next.js Route Handlers.
- Server Actions untuk operasi yang sesuai.
- Server-side business services.
- Supabase server client.

**Database**
- PostgreSQL.
- Supabase Database.
- Supabase Auth.
- Supabase Storage.
- Supabase Realtime (opsional).

**Additional**
- QR Code library.
- PDF generation library.
- Excel export library.
- Date and currency utilities.
- Testing framework.
- AI provider integration hanya jika fitur AI diaktifkan di luar MVP.

### 6.2 Architecture Diagram

```text
Browser
   |
   v
Next.js Application
   |
   +-- UI Components
   +-- Server Actions
   +-- API Route Handlers
   +-- Authentication / Authorization
   +-- Business Services
   +-- Data Access Layer
             |
             v
         Supabase
             |
             +-- PostgreSQL
             +-- Auth
             +-- Storage
```

Business logic untuk harga, pembayaran, stok, dan workflow tidak boleh hanya berada di komponen frontend.

### 6.3 Security

- Password dikelola Supabase Auth.
- Server-side role verification.
- Input validation menggunakan Zod.
- Supabase service role key hanya di server.
- RLS aktif untuk tabel yang terekspos melalui Supabase Data API.
- Query menggunakan authenticated server context.
- Rate limiting untuk endpoint sensitif.
- Audit log untuk perubahan penting.
- Tidak menyimpan password dalam tabel aplikasi.
- Tidak menyimpan data kartu pembayaran.
- Backup database secara berkala.

---

## 7. DATABASE DESIGN

### 7.1 Database Conventions

- Primary key: UUID.
- Foreign key: UUID.
- Timestamp: TIMESTAMPTZ.
- Currency: BIGINT dalam satuan rupiah.
- Quantity/weight: NUMERIC.
- Soft delete untuk entitas master yang memiliki histori transaksi.
- Status menggunakan CHECK constraint atau PostgreSQL ENUM.
- `created_at` dan `updated_at` pada tabel yang relevan.

Semua uang disimpan sebagai bilangan bulat rupiah, bukan floating point.

### 7.2 Entity List

1. `profiles`
2. `roles`
3. `permissions`
4. `role_permissions`
5. `customers`
6. `services`
7. `service_price_histories`
8. `orders`
9. `order_items`
10. `order_status_histories`
11. `order_qr_codes`
12. `payments`
13. `payment_reversals`
14. `inventory_categories`
15. `inventory_items`
16. `suppliers`
17. `inventory_transactions`
18. `expense_categories`
19. `expenses`
20. `qc_templates`
21. `qc_template_items`
22. `quality_checks`
23. `quality_check_items`
24. `notifications`
25. `audit_logs`
26. `business_settings`

### 7.3 Table Specifications

#### profiles

- `id` UUID PK, references `auth.users(id)`.
- `full_name` VARCHAR.
- `phone` VARCHAR nullable.
- `role_id` UUID FK.
- `is_active` BOOLEAN.
- `created_at` TIMESTAMPTZ.
- `updated_at` TIMESTAMPTZ.

#### roles

- `id` UUID PK.
- `name` VARCHAR UNIQUE.
- `description` TEXT.
- `created_at` TIMESTAMPTZ.

Default roles: `OWNER`, `ADMIN`, `OPERATOR`.

#### permissions

- `id` UUID PK.
- `code` VARCHAR UNIQUE.
- `description` TEXT.

#### role_permissions

- `id` UUID PK.
- `role_id` UUID FK.
- `permission_id` UUID FK.
- `UNIQUE(role_id, permission_id)`.

#### customers

- `id` UUID PK.
- `name` VARCHAR NOT NULL.
- `phone` VARCHAR.
- `address` TEXT nullable.
- `notes` TEXT nullable.
- `is_active` BOOLEAN.
- `created_at` TIMESTAMPTZ.
- `updated_at` TIMESTAMPTZ.

#### services

- `id` UUID PK.
- `name` VARCHAR NOT NULL.
- `description` TEXT.
- `category` VARCHAR.
- `pricing_type` VARCHAR.
- `current_price` BIGINT.
- `minimum_quantity` NUMERIC.
- `estimated_duration_hours` INTEGER.
- `is_active` BOOLEAN.
- `created_at` TIMESTAMPTZ.
- `updated_at` TIMESTAMPTZ.

`pricing_type`: `PER_KG`, `PER_ITEM`, `FIXED`.

#### service_price_histories

- `id` UUID PK.
- `service_id` UUID FK.
- `old_price` BIGINT.
- `new_price` BIGINT.
- `changed_by` UUID FK.
- `changed_at` TIMESTAMPTZ.
- `reason` TEXT nullable.

#### orders

- `id` UUID PK.
- `order_number` VARCHAR UNIQUE.
- `customer_id` UUID FK.
- `received_by` UUID FK.
- `order_status` VARCHAR.
- `payment_status` VARCHAR.
- `order_date` TIMESTAMPTZ.
- `due_date` TIMESTAMPTZ.
- `estimated_weight` NUMERIC nullable.
- `actual_weight` NUMERIC nullable.
- `subtotal` BIGINT.
- `discount` BIGINT.
- `additional_charges` BIGINT.
- `total_amount` BIGINT.
- `notes` TEXT.
- `cancellation_reason` TEXT nullable.
- `cancelled_at` TIMESTAMPTZ nullable.
- `created_at` TIMESTAMPTZ.
- `updated_at` TIMESTAMPTZ.

#### order_items

- `id` UUID PK.
- `order_id` UUID FK.
- `service_id` UUID FK nullable.
- `service_name_snapshot` VARCHAR.
- `pricing_type_snapshot` VARCHAR.
- `unit_price_snapshot` BIGINT.
- `quantity` NUMERIC.
- `unit` VARCHAR.
- `subtotal` BIGINT.
- `notes` TEXT nullable.

Service snapshots preserve historical transaction values.

#### order_status_histories

- `id` UUID PK.
- `order_id` UUID FK.
- `previous_status` VARCHAR nullable.
- `new_status` VARCHAR.
- `changed_by` UUID FK.
- `notes` TEXT nullable.
- `changed_at` TIMESTAMPTZ.

#### order_qr_codes

- `id` UUID PK.
- `order_id` UUID FK UNIQUE.
- `token_hash` VARCHAR UNIQUE.
- `generated_at` TIMESTAMPTZ.
- `revoked_at` TIMESTAMPTZ nullable.

#### payments

- `id` UUID PK.
- `order_id` UUID FK.
- `payment_number` VARCHAR UNIQUE.
- `payment_method` VARCHAR.
- `amount` BIGINT.
- `reference_number` VARCHAR nullable.
- `verification_status` VARCHAR.
- `received_at` TIMESTAMPTZ nullable.
- `verified_by` UUID FK nullable.
- `notes` TEXT nullable.
- `created_at` TIMESTAMPTZ.

#### payment_reversals

- `id` UUID PK.
- `payment_id` UUID FK.
- `amount` BIGINT.
- `reason` TEXT.
- `processed_by` UUID FK.
- `processed_at` TIMESTAMPTZ.

#### inventory_categories

- `id` UUID PK.
- `name` VARCHAR.
- `description` TEXT nullable.

#### suppliers

- `id` UUID PK.
- `name` VARCHAR.
- `phone` VARCHAR nullable.
- `address` TEXT nullable.
- `notes` TEXT nullable.

#### inventory_items

- `id` UUID PK.
- `category_id` UUID FK nullable.
- `supplier_id` UUID FK nullable.
- `name` VARCHAR.
- `sku` VARCHAR UNIQUE nullable.
- `unit` VARCHAR.
- `current_stock` NUMERIC.
- `minimum_stock` NUMERIC.
- `average_purchase_price` BIGINT.
- `is_active` BOOLEAN.
- `created_at` TIMESTAMPTZ.
- `updated_at` TIMESTAMPTZ.

#### inventory_transactions

- `id` UUID PK.
- `inventory_item_id` UUID FK.
- `transaction_type` VARCHAR.
- `quantity` NUMERIC.
- `unit_cost` BIGINT nullable.
- `reference_type` VARCHAR nullable.
- `reference_id` UUID nullable.
- `notes` TEXT nullable.
- `created_by` UUID FK.
- `created_at` TIMESTAMPTZ.

#### expense_categories

- `id` UUID PK.
- `name` VARCHAR.
- `description` TEXT nullable.
- `is_active` BOOLEAN.

#### expenses

- `id` UUID PK.
- `category_id` UUID FK.
- `amount` BIGINT.
- `description` TEXT.
- `expense_date` DATE.
- `payment_method` VARCHAR nullable.
- `created_by` UUID FK.
- `created_at` TIMESTAMPTZ.

#### qc_templates

- `id` UUID PK.
- `name` VARCHAR.
- `service_id` UUID FK nullable.
- `is_active` BOOLEAN.

#### qc_template_items

- `id` UUID PK.
- `template_id` UUID FK.
- `label` VARCHAR.
- `is_required` BOOLEAN.
- `sort_order` INTEGER.

#### quality_checks

- `id` UUID PK.
- `order_id` UUID FK UNIQUE.
- `inspector_id` UUID FK.
- `status` VARCHAR.
- `notes` TEXT nullable.
- `inspected_at` TIMESTAMPTZ.

#### quality_check_items

- `id` UUID PK.
- `quality_check_id` UUID FK.
- `template_item_id` UUID FK nullable.
- `label_snapshot` VARCHAR.
- `is_passed` BOOLEAN.
- `notes` TEXT nullable.

#### notifications

- `id` UUID PK.
- `recipient_id` UUID FK.
- `type` VARCHAR.
- `title` VARCHAR.
- `message` TEXT.
- `entity_type` VARCHAR nullable.
- `entity_id` UUID nullable.
- `is_read` BOOLEAN.
- `created_at` TIMESTAMPTZ.

#### audit_logs

- `id` UUID PK.
- `user_id` UUID FK nullable.
- `action` VARCHAR.
- `entity_type` VARCHAR.
- `entity_id` UUID nullable.
- `old_values` JSONB nullable.
- `new_values` JSONB nullable.
- `ip_address` INET nullable.
- `created_at` TIMESTAMPTZ.

#### business_settings

- `id` UUID PK.
- `setting_key` VARCHAR UNIQUE.
- `setting_value` JSONB.
- `updated_by` UUID FK.
- `updated_at` TIMESTAMPTZ.

---

## 8. COMPLETE ERD

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : owns
    ROLES ||--o{ PROFILES : assigned
    ROLES ||--o{ ROLE_PERMISSIONS : has
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : grants

    CUSTOMERS ||--o{ ORDERS : places
    PROFILES ||--o{ ORDERS : receives
    ORDERS ||--|{ ORDER_ITEMS : contains
    SERVICES ||--o{ ORDER_ITEMS : referenced
    SERVICES ||--o{ SERVICE_PRICE_HISTORIES : tracks

    PROFILES ||--o{ SERVICE_PRICE_HISTORIES : changes
    ORDERS ||--o{ ORDER_STATUS_HISTORIES : tracks
    PROFILES ||--o{ ORDER_STATUS_HISTORIES : updates
    ORDERS ||--o| ORDER_QR_CODES : identifies

    ORDERS ||--o{ PAYMENTS : receives
    PAYMENTS ||--o{ PAYMENT_REVERSALS : reversed_by
    PROFILES ||--o{ PAYMENTS : verifies

    INVENTORY_CATEGORIES ||--o{ INVENTORY_ITEMS : categorizes
    SUPPLIERS ||--o{ INVENTORY_ITEMS : supplies
    INVENTORY_ITEMS ||--o{ INVENTORY_TRANSACTIONS : records
    PROFILES ||--o{ INVENTORY_TRANSACTIONS : creates

    EXPENSE_CATEGORIES ||--o{ EXPENSES : categorizes
    PROFILES ||--o{ EXPENSES : records

    SERVICES ||--o{ QC_TEMPLATES : uses
    QC_TEMPLATES ||--|{ QC_TEMPLATE_ITEMS : contains
    ORDERS ||--o| QUALITY_CHECKS : inspected
    PROFILES ||--o{ QUALITY_CHECKS : performs
    QUALITY_CHECKS ||--|{ QUALITY_CHECK_ITEMS : contains

    PROFILES ||--o{ NOTIFICATIONS : receives
    PROFILES ||--o{ AUDIT_LOGS : performs
```

Catatan:
- `auth.users` merupakan tabel internal Supabase Auth, bukan tabel yang dibuat ulang.
- Foreign key ke `auth.users` harus menggunakan UUID.
- Beberapa relasi dapat menggunakan nullable foreign key sesuai kebutuhan.
- Referensi polymorphic seperti `entity_type` dan `entity_id` pada `audit_logs` tidak menggunakan foreign key langsung.
- Constraint dan index harus dibuat dalam migration SQL.

---

## 9. API SPECIFICATION

Base path: `/api/v1`

Semua endpoint internal membutuhkan autentikasi kecuali endpoint login/reset password yang ditangani Supabase Auth.

Response standard:

```json
{
  "success": true,
  "message": "Operation successful",
  "data": {},
  "meta": null
}
```

Error response:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": {
    "field": ["Error description"]
  }
}
```

### 9.1 Authentication

| Method | Endpoint | Description |
|---|---|---|
| GET | `/auth/me` | Current user |
| POST | `/auth/logout` | Logout |
| POST | `/auth/forgot-password` | Request password reset |

Login menggunakan Supabase Auth SDK.

### 9.2 Dashboard

| Method | Endpoint | Description |
|---|---|---|
| GET | `/dashboard/summary` | KPI summary |
| GET | `/dashboard/revenue-chart` | Revenue chart |
| GET | `/dashboard/order-chart` | Order chart |
| GET | `/dashboard/recent-orders` | Recent orders |
| GET | `/dashboard/alerts` | Business alerts |

Query: `start_date`, `end_date`.

### 9.3 Customers

| Method | Endpoint | Description |
|---|---|---|
| GET | `/customers` | List customers |
| POST | `/customers` | Create customer |
| GET | `/customers/:id` | Customer detail |
| PATCH | `/customers/:id` | Update customer |
| GET | `/customers/:id/orders` | Customer history |
| PATCH | `/customers/:id/status` | Activate/deactivate |

### 9.4 Services

| Method | Endpoint | Description |
|---|---|---|
| GET | `/services` | List services |
| POST | `/services` | Create service |
| GET | `/services/:id` | Service detail |
| PATCH | `/services/:id` | Update service |
| PATCH | `/services/:id/status` | Update service status |
| GET | `/services/:id/price-history` | Price history |

### 9.5 Orders

| Method | Endpoint | Description |
|---|---|---|
| GET | `/orders` | List orders |
| POST | `/orders` | Create order |
| GET | `/orders/:id` | Order detail |
| PATCH | `/orders/:id` | Update order |
| POST | `/orders/:id/cancel` | Cancel order |
| POST | `/orders/:id/recalculate` | Recalculate total |
| GET | `/orders/:id/receipt` | Generate receipt |
| GET | `/orders/:id/qr` | Retrieve QR |
| GET | `/orders/qr/:token` | Resolve QR token |

List query: `search`, `status`, `payment_status`, `customer_id`, `start_date`, `end_date`, `page`, `limit`, `sort`.

### 9.6 Workflow

| Method | Endpoint | Description |
|---|---|---|
| GET | `/orders/:id/workflow` | Workflow history |
| POST | `/orders/:id/workflow/transition` | Update workflow status |
| GET | `/operations/queue` | Operator queue |
| GET | `/operations/overdue` | Overdue orders |

Transition request:

```json
{
  "new_status": "WASHING",
  "notes": "Proses pencucian dimulai"
}
```

Server must validate the transition and permission before saving.

### 9.7 Payments

| Method | Endpoint | Description |
|---|---|---|
| GET | `/orders/:id/payments` | Payment history |
| POST | `/orders/:id/payments` | Create payment |
| POST | `/payments/:id/verify` | Verify digital payment |
| POST | `/payments/:id/reverse` | Reverse payment |
| GET | `/payments` | Payment list |

Payment request:

```json
{
  "payment_method": "CASH",
  "amount": 50000,
  "reference_number": null,
  "notes": "Pembayaran pelanggan"
}
```

Digital payment:

```json
{
  "payment_method": "QRIS",
  "amount": 50000,
  "reference_number": "QR-REFERENCE-001"
}
```

Payment digital yang belum diverifikasi tidak dihitung sebagai pembayaran sah.

### 9.8 Inventory

| Method | Endpoint | Description |
|---|---|---|
| GET | `/inventory` | Inventory list |
| POST | `/inventory` | Create item |
| GET | `/inventory/:id` | Item detail |
| PATCH | `/inventory/:id` | Update item |
| POST | `/inventory/:id/transactions` | Record stock movement |
| GET | `/inventory/:id/history` | Stock history |
| GET | `/inventory/alerts` | Low stock |

Transaction request:

```json
{
  "transaction_type": "STOCK_IN",
  "quantity": 10,
  "unit_cost": 25000,
  "notes": "Pembelian deterjen"
}
```

### 9.9 Expenses

| Method | Endpoint | Description |
|---|---|---|
| GET | `/expenses` | Expense list |
| POST | `/expenses` | Create expense |
| GET | `/expenses/:id` | Expense detail |
| PATCH | `/expenses/:id` | Update expense |
| POST | `/expenses/:id/cancel` | Cancel expense |

### 9.10 Quality Control

| Method | Endpoint | Description |
|---|---|---|
| GET | `/orders/:id/qc` | QC detail |
| POST | `/orders/:id/qc` | Create QC inspection |
| PATCH | `/qc/:id` | Update inspection |
| POST | `/qc/:id/complete` | Complete inspection |
| GET | `/qc/templates` | List templates |

### 9.11 Employees

| Method | Endpoint | Description |
|---|---|---|
| GET | `/employees` | Employee list |
| POST | `/employees` | Create employee |
| GET | `/employees/:id` | Employee detail |
| PATCH | `/employees/:id` | Update employee |
| PATCH | `/employees/:id/status` | Account status |
| GET | `/employees/:id/activity` | Activity history |

Account creation must use a protected server-side Supabase Admin operation.

### 9.12 Reports

| Method | Endpoint | Description |
|---|---|---|
| GET | `/reports/orders` | Order report |
| GET | `/reports/revenue` | Revenue report |
| GET | `/reports/payments` | Payment report |
| GET | `/reports/expenses` | Expense report |
| GET | `/reports/inventory` | Inventory report |
| GET | `/reports/services` | Service report |
| GET | `/reports/employees` | Employee report |
| GET | `/reports/export` | Export report |

All report endpoints support date filters when applicable.

---

## 10. API IMPLEMENTATION RULES

1. Validate every request using Zod.
2. Verify user session on the server.
3. Check permission before executing business operations.
4. Use PostgreSQL transactions for operations involving multiple tables.
5. Use idempotency keys for payment creation and sensitive requests.
6. Return consistent error responses.
7. Use pagination for list endpoints.
8. Prevent direct manipulation of financial totals from frontend requests.
9. Store monetary values as integer rupiah.
10. Record important operations in `audit_logs`.
11. Use database constraints for uniqueness and integrity.
12. Use database functions or transactional service operations for order number generation, stock updates, and payment reconciliation.

**Important implementation note:** Route Handlers and Server Actions must call the same service layer. Business rules must not be duplicated between two execution paths.

---

## 11. APPLICATION FOLDER STRUCTURE

```text
laundry-os/
├── public/
│   ├── images/
│   ├── icons/
│   └── logo/
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/
│   │   │   └── forgot-password/
│   │   ├── (dashboard)/
│   │   │   ├── dashboard/
│   │   │   ├── orders/
│   │   │   ├── customers/
│   │   │   ├── services/
│   │   │   ├── operations/
│   │   │   ├── inventory/
│   │   │   ├── finance/
│   │   │   ├── employees/
│   │   │   ├── quality-control/
│   │   │   ├── reports/
│   │   │   ├── notifications/
│   │   │   └── settings/
│   │   ├── api/v1/
│   │   │   ├── auth/
│   │   │   ├── dashboard/
│   │   │   ├── customers/
│   │   │   ├── services/
│   │   │   ├── orders/
│   │   │   ├── payments/
│   │   │   ├── inventory/
│   │   │   ├── expenses/
│   │   │   ├── employees/
│   │   │   ├── qc/
│   │   │   └── reports/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/
│   │   ├── layout/
│   │   ├── dashboard/
│   │   ├── orders/
│   │   ├── customers/
│   │   ├── services/
│   │   ├── operations/
│   │   ├── inventory/
│   │   ├── finance/
│   │   ├── employees/
│   │   ├── quality-control/
│   │   ├── reports/
│   │   └── shared/
│   ├── features/
│   │   ├── auth/
│   │   ├── orders/
│   │   ├── payments/
│   │   ├── inventory/
│   │   ├── finance/
│   │   ├── workflow/
│   │   └── quality-control/
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts
│   │   │   ├── server.ts
│   │   │   └── admin.ts
│   │   ├── auth/
│   │   ├── permissions/
│   │   ├── validations/
│   │   ├── utils/
│   │   └── constants/
│   ├── services/
│   │   ├── order.service.ts
│   │   ├── payment.service.ts
│   │   ├── inventory.service.ts
│   │   ├── finance.service.ts
│   │   ├── workflow.service.ts
│   │   └── report.service.ts
│   ├── repositories/
│   │   ├── order.repository.ts
│   │   ├── payment.repository.ts
│   │   ├── customer.repository.ts
│   │   └── inventory.repository.ts
│   ├── types/
│   │   ├── database.types.ts
│   │   ├── api.types.ts
│   │   └── domain.types.ts
│   └── middleware.ts
├── supabase/
│   ├── migrations/
│   ├── seed.sql
│   └── config.toml
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

Folder structure harus tetap modular. Hindari menaruh seluruh business logic di dalam `page.tsx` atau file API route.

---

## 12. USER INTERFACE REQUIREMENTS

### 12.1 Design Direction

Visual identity: modern, professional, minimalist, clean, business-oriented.

Recommended color palette:
- Primary: Deep Emerald.
- Secondary: Soft Green.
- Background: Off White.
- Surface: White.
- Text: Dark Charcoal.
- Success: Green.
- Warning: Amber.
- Danger: Red.

### 12.2 Layout

Desktop:
- Sidebar navigation.
- Top navigation.
- Main content.
- Dashboard cards.
- Data tables.

Mobile:
- Collapsible navigation.
- Responsive cards.
- Scrollable tables.
- Touch-friendly controls.

### 12.3 Required UI Components

Sidebar, Header, Breadcrumb, Stat cards, Data table, Search, Filter, Date picker, Status badge, Dialog, Confirmation modal, Form, Toast notification, Dropdown, Pagination, Chart, QR scanner, Printable receipt.

### 12.4 Order Status Colors

| Status | Color |
|---|---|
| Received | Blue |
| Sorting | Slate |
| Washing | Cyan |
| Drying | Orange |
| Ironing | Purple |
| Quality Control | Amber |
| Packaging | Teal |
| Ready for Pickup | Green |
| Completed | Dark Green |
| Cancelled | Red |

---

## 13. ACCEPTANCE CRITERIA

### AC-001 Authentication
Given an active user, when valid credentials are entered, the user can log in and access authorized pages. Given an inactive user, when login is attempted, access must be denied. Given an operator, when accessing the finance page directly, the server must return an authorization error.

### AC-002 Order Creation
Given an authorized admin, when a customer and valid service items are selected, the system creates a unique order. The system must calculate item subtotal, additional charges, discount, and total amount. The order and all items must be saved atomically.

### AC-003 Pricing
Given a kiloan service with price Rp7.000/kg and actual weight 5 kg, the subtotal must be Rp35.000. Given a unit service with price Rp20.000 and quantity 2, the subtotal must be Rp40.000. Updating a service price must not change existing order item snapshots.

### AC-004 Order Tracking
Given a valid order, when the operator changes the workflow status, the system must validate the transition, update current order status, save status history, and record actor and timestamp. Invalid transitions must be rejected.

### AC-005 QR Code
Given a newly created order, the system generates a unique QR Code. When an authenticated user scans a valid QR, the system displays the correct order. Invalid or revoked QR tokens must not expose order data.

### AC-006 Payment
Given a total bill of Rp75.000, when a valid cash payment of Rp50.000 is recorded, payment status must become PARTIAL. When another valid payment of Rp25.000 is recorded, payment status must become PAID. Unverified digital payments must not be included in the confirmed paid amount. Duplicate payment requests must not create duplicate transactions.

### AC-007 Inventory
Given a stock balance of 20 units, when a stock-out transaction of 5 units is recorded, stock becomes 15 units. The system must reject transactions that create negative stock unless the owner has explicitly enabled an authorized adjustment policy. Every stock movement must be recorded.

### AC-008 Quality Control
Given a completed QC checklist with all required items passed, the order can proceed to READY_FOR_PICKUP. Given one required checklist item is failed or incomplete, the system must prevent the transition.

### AC-009 Financial Reports
Given recorded payments and expenses, the financial report must display consistent totals. Revenue, cash received, outstanding receivables, and expenses must remain separate metrics. The report must not count unverified digital payments as received cash.

### AC-010 Employee Management
Given an owner, the owner can create employee accounts and assign roles. Given an operator, the operator cannot assign roles or modify another employee's permissions.

### AC-011 Reports
Given a selected date range, reports must display records belonging to that period. Exported data must match the filtered records displayed in the application.

### AC-012 Audit Logs
Given an important financial or operational change, the system must record actor, action, entity, timestamp, previous values where applicable, and new values where applicable. Audit logs must not be editable by ordinary application users.

### AC-013 Responsive UI
All core pages must be usable on desktop, tablet, and smartphone. Core workflows must not require a desktop-only interaction.

---

## 14. TESTING STRATEGY

**Unit Testing:** price calculations, payment status calculation, workflow transition validation, inventory stock calculations, permission checking, report aggregation.

**Integration Testing:** order creation and item insertion, payment recording and reconciliation, inventory transactions, QC completion and workflow transitions, audit log generation.

**End-to-End Testing (Playwright):**
1. Login as owner.
2. Create employee.
3. Create customer.
4. Create laundry order.
5. Print order receipt.
6. Scan QR Code.
7. Update laundry workflow.
8. Complete QC.
9. Record payment.
10. Complete order.
11. Review financial report.

---

## 15. DEVELOPMENT ROADMAP

- **Phase 1 — Foundation:** project setup, Supabase configuration, database migrations, authentication, roles and permissions, dashboard layout.
- **Phase 2 — Core Management:** customer management, service management, order management, pricing calculation, receipt generation.
- **Phase 3 — Laundry Operations:** workflow engine, QR Code, operator dashboard, QC checklist, order history.
- **Phase 4 — Financial Management:** payment management, payment verification, expense management, inventory management.
- **Phase 5 — Reporting:** dashboard analytics, financial reports, operational reports, export PDF/XLSX.
- **Phase 6 — Finalization:** security review, testing, performance optimization, backup configuration, deployment, user acceptance testing.

---

## 16. DEFINITION OF DONE

1. Seluruh fitur MVP dapat berjalan sesuai requirement.
2. Authentication dan authorization telah diuji.
3. Semua operasi penting memiliki audit trail.
4. Tidak terdapat kesalahan perhitungan transaksi.
5. Tidak terdapat duplikasi pembayaran.
6. Workflow pesanan berjalan sesuai aturan.
7. Database memiliki constraint dan index yang diperlukan.
8. Seluruh halaman utama responsif.
9. Unit, integration, dan E2E testing untuk alur kritis berhasil.
10. Backup dan recovery procedure tersedia.
11. Deployment production berjalan dengan environment yang aman.
12. Owner dapat menjalankan operasional sehari-hari tanpa bergantung pada pencatatan manual.

---

## 17. FUTURE DEVELOPMENT

- Payment gateway otomatis.
- WhatsApp Business API.
- Customer loyalty.
- Advanced inventory costing.
- Machine capacity management.
- AI business insights.
- Demand forecasting.
- Multi-outlet support.
- Accounting double-entry.
- Online booking.

> **Catatan scope AI:** AI chatbot termasuk out-of-scope MVP pada §2.2. Skill AI Assistant disediakan sebagai kapabilitas opsional pasca-MVP dan tidak boleh diaktifkan tanpa persetujuan scope tertulis.
