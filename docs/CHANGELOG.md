# Changelog

Semua perubahan penting pada sistem agent, skill, dokumentasi, dan implementasi LaundryOS dicatat di sini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) dan versi mengikuti semver untuk sistem agent/dokumentasi.

## [Unreleased]

### Added

- Implementasi Fase 6 — Finalization:
  - Migration `20261223000009_phase6_admin_settings_rpcs.sql`: helper `employee_json`, `is_role_owner`, `active_owner_count`, `upsert_business_setting`; RPC `create_employee_profile`, `update_employee`, `set_employee_status`, `save_business_settings`, `set_business_logo_path`; replace `generate_order_reminders` (memakai `notifications.due_soon_hours`) dan `start_quality_check` (memprioritaskan `qc.default_template_id`); RPC khusus `service_role`: `generate_all_order_reminders`, `cleanup_expired_idempotency_keys`.
  - Service `employee.service` (list/detail/create via Supabase Admin API tanpa password default + kompensasi, update, status + ban Auth best-effort, reset password, aktivitas + rekap), perluasan `settings.service` (`getSettings` cached, update via RPC, upload/hapus logo bucket `business-assets` dengan validasi magic bytes), dan `maintenance.service` untuk cron.
  - Endpoint `/api/v1`: `GET/POST /employees`, `GET/PATCH /employees/:id`, `PATCH /employees/:id/status`, `GET /employees/:id/activity`, `POST /employees/:id/reset-password`, `GET/PATCH /settings`, `POST/DELETE /settings/logo`; publik terbatas `GET /api/health`; cron `GET/POST /api/cron/reminders` dengan `CRON_SECRET` timing-safe.
  - UI: halaman karyawan (`/employees`, `/employees/new`, `/employees/[id]`, `/employees/[id]/edit`) dengan filter, status akun, reset password, ringkasan dan riwayat aktivitas; halaman pengaturan (`/settings`) dengan form identitas bisnis, format pesanan, notifikasi, template QC default, format nota, upload/hapus logo, dan preferensi terkunci.
  - Integrasi settings: nota memakai ukuran kertas 58/80mm, logo, QR, footer; QC memprioritaskan template default; pengingat jatuh tempo memakai batas jam dari settings.
  - Hardening: CSP + HSTS (production) di `next.config.ts`; pemeriksaan origin mutasi `/api/v1/*` dan bypass `/api/health` & `/api/cron` di `proxy.ts`; rate limit pembayaran, QR resolve, upload foto QC, upload logo, pembuatan karyawan, reset password, dan cron; `.env.example` ditambah `APP_URL`, `NEXT_PUBLIC_APP_ENV`, `CRON_SECRET`.
  - Unit test tambahan: schema karyawan/settings, validasi upload logo, rate limit (total 99 test). Skenario PGlite Fase 6: 75 pemeriksaan tambahan (total 273 pemeriksaan lulus).
  - Dokumentasi: ADR-0006, `docs/RUNBOOK.md`, `docs/QA_REPORT.md`, `docs/UAT_CHECKLIST.md`; pembaruan `docs/API.md`, `docs/DATABASE.md`, `docs/SECURITY.md`, `docs/TESTING.md`, `README.md`.
  - Belum terverifikasi di lingkungan ini: Supabase lokal/Docker nyata, unggah logo ke Storage, pengiriman email reset password, E2E browser, uji restore backup, dan UAT manusia (lihat `docs/QA_REPORT.md`).
- ADR-0006 (administrasi karyawan, business settings, cron, dan hardening Fase 6).

- Implementasi Fase 5 — Reporting:
  - Migration `20261223000008_phase5_reporting_rpcs.sql`: helper periode/metrik (`jakarta_day_start`, `assert_report_range`, `revenue_between`, `cash_received_between`, `expenses_between`, `receivables_as_of`, `inventory_usage_cost_between`), RPC `get_dashboard_summary`, `get_dashboard_trend`, `report_revenue`, `report_orders`, `report_payments`, `report_expenses`, `report_inventory`, `report_services`, `report_customers`, `report_employees`, `report_delayed`, `log_report_export`.
  - Service `report.service` dengan `ReportView` ternormalisasi (KPI, tabel, chart, filter, periode) yang dipakai bersama oleh UI dan ekspor; helper periode `Asia/Jakarta` di `src/lib/reports/period.ts`; rate limit in-memory untuk ekspor.
  - Endpoint `/api/v1`: `GET /dashboard`, `GET /reports/:type`, `GET /reports/:type/export?format=pdf|xlsx`, `GET /audit-logs`.
  - Dashboard nyata (`/dashboard`): KPI operasional + KPI finansial OWNER, tren 30 hari (chart `recharts` + tabel alternatif), widget pesanan terbaru, jatuh tempo terdekat, belum lunas, stok menipis, performa layanan, dan pengeluaran bulan ini.
  - Halaman laporan (`/reports`): tab jenis laporan sesuai permission, filter periode/status/pembayaran, preset periode, ringkasan KPI, chart, tabel, dan tombol ekspor PDF/XLSX.
  - Halaman audit viewer (`/audit`, OWNER) dengan filter aksi/entitas/tanggal/pencarian, pagination, dan detail `old_values`/`new_values`; menu Audit Log ditambahkan di navigasi.
  - Ekspor PDF (`pdfkit`) dan XLSX (penulis OOXML minimal + `fflate`, tanpa dependency rentan).
  - Unit test tambahan: periode laporan `Asia/Jakarta` dan ekspor PDF/XLSX (total 81 test).
- Dependency baru: `recharts`, `pdfkit` + `@types/pdfkit`, `fflate` (ADR-0005).
- ADR-0005 (agregasi laporan, ekspor PDF/XLSX, dan audit viewer Fase 5).

- Implementasi Fase 4 — Financial Management:
  - Migration `20261223000007_phase4_finance_inventory_rpcs.sql`: RPC `generate_payment_number`, `create_payment`, `verify_payment`, `reject_payment`, `reverse_payment`, `save_expense`, `cancel_expense`, `save_inventory_category`, `save_supplier`, `save_inventory_item`, `record_inventory_transaction`, `set_inventory_negative_policy`; helper `notify_low_stock`; pembaruan `payment_status_for_order`; perubahan constraint transaksi inventaris (`quantity <> 0`, catatan wajib untuk `ADJUSTMENT`) dan penghapusan CHECK non-negatif `inventory_items.current_stock` (kebijakan stok negatif lewat setting `inventory.allow_negative_stock`).
  - Service layer `payment.service`, `expense.service`, `inventory.service` dengan DTO role-aware dan permission server-side.
  - 16 route handler `/api/v1` untuk pembayaran (create/verify/reject/reverse/list), pengeluaran (list/detail/create/update/cancel), dan inventaris (item, transaksi, riwayat, peringatan stok, kategori, supplier, kebijakan stok negatif).
  - Server actions `finance` dan `inventory`.
  - Halaman UI: pembayaran (`/finance` dengan filter + aksi verifikasi/tolak/reversal di detail pesanan), pengeluaran (`/finance/expenses`, `/finance/expenses/new`, `/finance/expenses/[id]`, `/finance/expenses/[id]/edit`), inventaris (`/inventory`, `/inventory/new`, `/inventory/[id]`, `/inventory/[id]/edit`, `/inventory/alerts`, `/inventory/categories`, `/inventory/suppliers`), serta panel pembayaran (ringkasan tagihan, daftar pembayaran, catat pembayaran, verifikasi/tolak/reversal) di detail pesanan.
  - Komponen: `PaymentForm`, `ReversePaymentForm`, `ExpenseForm`, `InventoryItemForm`, `InventoryTransactionForm`, `CategoryForm`, `SupplierForm`; validasi Zod `payment`, `expense`, `inventory`; konstanta status pengeluaran dan tipe transaksi inventaris; badge `VerificationStatusBadge` dan `ExpenseStatusBadge`; helper `formatQuantity`.
  - Notifikasi baru: `PAYMENT_PENDING`, `PAYMENT_VERIFIED`, `PAYMENT_UNPAID`, `EXPENSE_CANCELLED`, `LOW_STOCK` (dedup 24 jam per item).
  - Unit test tambahan: schema pembayaran/pengeluaran/inventaris dan `formatQuantity` (total 69 test).
- ADR-0004 (keuangan dan inventaris transaksional Fase 4).

- Implementasi Fase 3 — Laundry Operations:
  - Migration `20261223000006_phase3_workflow_qc_rpcs.sql`: helper `notify_users_with_permission` dan `assert_qc_passed`, trigger notifikasi pesanan baru, RPC `transition_order_status`, `correct_order_status`, `resolve_order_qr`, `rotate_order_qr`, `revoke_order_qr`, `start_quality_check`, `submit_quality_check`, `save_qc_template`, `generate_order_reminders`.
  - Service layer `workflow.service`, `qr.service`, `quality-control.service`, `notification.service` dengan DTO role-aware dan permission server-side.
  - 18 route handler `/api/v1` untuk workflow, antrean operasional, QR scan/rotate/revoke, QC (mulai, submit, unggah foto, signed URL, template), dan notifikasi (daftar, tandai dibaca, tandai semua, pengingat jatuh tempo).
  - Server actions `workflow`, `quality-control`, `notifications`, dan `scan`.
  - Halaman UI: antrean operasional (`/operations`), scan QR (`/scan`) dengan input manual dan kamera (`BarcodeDetector` + fallback), pusat notifikasi (`/notifications`), quality control (`/quality-control`, `/quality-control/[orderId]`, `/quality-control/templates`, `/quality-control/templates/new`, `/quality-control/templates/[id]`), serta panel alur produksi, koreksi status, QR rotate/revoke, dan tautan QC di detail pesanan.
  - Komponen: `StatusCorrectionForm`, `QcForm`, `QcTemplateForm`, `QrScannerForm`; validasi Zod `workflow`, `quality-control`, `notification`; konstanta status workflow/QC/notifikasi.
  - Bucket Storage `qc-photos` (private) dipakai untuk foto QC; perlu dibuat saat provisioning Supabase.
- ADR-0003 (workflow transaksional, QC gate, siklus QR, notifikasi internal Fase 3).

- Implementasi Fase 2 — Core Management:
  - Migration `20261223000004_phase2_rpcs.sql` dan `20261223000005_customer_stats.sql`: RPC transaksional pelanggan, layanan, pesanan, idempotency, QR, audit, dan statistik pelanggan; kolom aditif `orders.internal_notes`.
  - Library domain: perhitungan harga `PER_KG`/`PER_ITEM`/`FIXED` dengan pembulatan half-up, token QR (hash SHA-256 + AES-256-GCM), helper tanggal `Asia/Jakarta`, normalisasi telepon, validasi Zod pelanggan/layanan/pesanan, pemetaan error RPC.
  - Service layer `customer.service`, `service-catalog.service`, `order.service`, `settings.service` dengan DTO role-aware (field finansial di-null-kan tanpa `payments.view`).
  - 15 route handler `/api/v1` untuk pelanggan, layanan, dan pesanan beserta envelope response konsisten dan `Idempotency-Key` pada `POST /orders`.
  - Halaman UI: daftar/detail/form pelanggan (`/customers`, `/customers/new`, `/customers/[id]`, `/customers/[id]/edit`), layanan + riwayat harga (`/services`, `/services/new`, `/services/[id]`, `/services/[id]/edit`), pesanan (`/orders`, `/orders/new`, `/orders/[id]`, `/orders/[id]/edit`) dengan aksi batal/hitung ulang sesuai permission, dan halaman cetak nota (`/orders/[id]/receipt`) dengan QR SVG.
  - Komponen shared: `Table`, `EmptyState`, `StatusBadge`, `Pagination`, `ActionForm`, `ReasonActionForm`, `PrintButton`.
  - Unit test tambahan: pricing, QR token, schema order, schema form pelanggan/layanan/pesanan, helper search params (total 57 test).
- Dependency baru: `qrcode` + `@types/qrcode` untuk render QR nota (ADR-0002).
- ADR-0001 (RPC transaksional & snapshot pricing) dan ADR-0002 (render QR nota).

- Implementasi Fase 1 — Foundation:
  - Scaffold Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS 4, token desain light/dark, font Plus Jakarta Sans + IBM Plex Mono.
  - Supabase clients (`server`, `client`, `admin` server-only), `src/proxy.ts` untuk refresh sesi dan proteksi route, callback auth (`code` dan `token_hash` recovery).
  - Halaman login, lupa password, reset password, akun nonaktif, halaman 403/404/error, form React Hook Form + Zod, server action auth.
  - RBAC server-side: permission codes + matrix role, `getAuthContext`, guard halaman, layout dasbor responsif (sidebar desktop collapse, topbar, drawer mobile, menu akun + logout), halaman dasbor dan placeholder 12 modul dengan guard permission.
  - Migration awal seluruh tabel PRD + kolom aditif, helper permission `private.*`, RLS seluruh tabel, trigger `updated_at`, seed role/permission/kategori/template QC/settings.
  - Unit test Vitest untuk matrix permission, navigasi, validasi auth, dan format.
  - `.env.example`, `vitest.config.ts`, konfigurasi Supabase lokal (`enable_signup=false`, password minimal 8).
- Dependency baru: `react-hook-form`, `@hookform/resolvers`.
- Permission `ai.use` diberikan ke ADMIN agar selaras dengan matrix `laundryos-auth-rbac` (fitur tetap opsional pasca-MVP).

### Changed

- Dokumentasi menyebut `supabase/config.jsonc` (bukan `config.toml`) sesuai Supabase CLI 3.x.
- Dokumentasi menyebut `src/proxy.ts` (Next.js 16) menggantikan `middleware.ts`.
- `docs/ARCHITECTURE.md` struktur modul mencantumkan `proxy.ts` dan `auth/callback`.

### Notes

- Verifikasi Fase 5: `npm run typecheck`, `npm run lint`, `npm test` (81 test), `npm run build` (route dashboard, laporan, ekspor, dan audit terbangun); verifikasi semantik PGlite diperluas menjadi 198 pemeriksaan lulus (termasuk KPI dashboard, tren 30 hari, definisi metrik revenue/cash received/receivables/expenses/profit, batas hari `Asia/Jakarta`, filter status/layanan/karyawan, role-aware operator/admin/owner, validasi rentang 366 hari, konsistensi dashboard = laporan, audit `report.export`); struktur PDF (`%PDF`/`%%EOF`) dan XML XLSX divalidasi.
- Belum terverifikasi di lingkungan ini untuk Fase 5: pembukaan file PDF/XLSX di aplikasi desktop (LibreOffice/Excel/Adobe) dan pembacaan data laporan dengan Supabase nyata; rate limit ekspor masih in-memory per instance (perlu penyimpanan bersama untuk deployment multi-instance, menyusul Fase 6).
- Verifikasi Fase 4: `npm run typecheck`, `npm run lint`, `npm test` (69 test), `npm run build` (route finance, pengeluaran, inventaris, dan panel pembayaran pesanan terbangun); verifikasi semantik PGlite diperluas menjadi 168 pemeriksaan lulus (termasuk pembayaran tunai/digital, overpayment, idempotency replay/conflict, verify/reject/reversal append-only, status `PARTIAL`/`PAID`/`REFUNDED`, pengeluaran create/update/cancel, inventaris average cost, low stock + dedup notifikasi, `ADJUSTMENT` signed, kebijakan stok negatif, referensi order, RLS, notifikasi, dan audit Fase 4).
- Verifikasi Fase 3: `npm run typecheck`, `npm run lint`, `npm test` (57 test), `npm run build` (route operasional, scan, QC, template QC, notifikasi, dan panel workflow pesanan terbangun); verifikasi semantik PGlite diperluas menjadi 101 pemeriksaan lulus (termasuk transisi workflow + berat aktual + QC gate + riwayat/audit/notifikasi, koreksi owner beralasan, QR resolve/rotate/revoke, start/submit QC FAILED/PASSED, prioritas template layanan, template QC, pengingat jatuh tempo sekali per hari, RLS notifikasi dan riwayat append-only, serta otorisasi operator/admin/owner).
- Belum terverifikasi di lingkungan ini untuk Fase 3: unggah/unduh foto ke Supabase Storage dan pemindaian kamera di perangkat nyata (butuh Supabase lokal/Docker dan browser dengan kamera); bucket `qc-photos` perlu dibuat manual.
- Verifikasi Fase 2: `npm run typecheck`, `npm run lint`, `npm test` (57 test), `npm run build` (route pelanggan/layanan/pesanan/nota terbangun); verifikasi semantik PGlite diperluas menjadi 56 pemeriksaan lulus (termasuk create_order + snapshot + QR + riwayat + audit, idempotency replay/conflict, update_order RECEIVED vs koreksi owner beralasan, overpayment, recalculate_order, cancel_order, histori harga, statistik pelanggan, dan otorisasi RPC operator).
- Verifikasi Fase 1: `npm run typecheck`, `npm run lint`, `npm test` (22 test), `npm run build`; smoke test dev server untuk `/`, `/login`, `/forgot-password`, `/reset-password`, `/akun-nonaktif`, `/dashboard` tanpa env.
- Migration, seed, helper permission, RLS, dan constraint diverifikasi secara semantik di PGlite (PostgreSQL WASM).
- Belum terverifikasi di lingkungan ini: `supabase start` / `db reset` via CLI dan integration/E2E database karena Docker/PostgreSQL tidak tersedia.
- `src/types/database.types.ts` diperluas manual untuk Fase 2, Fase 3, dan Fase 4; regenerate dengan `npm run supabase:types` setelah database lokal berjalan.
- Rate limiting dan audit log untuk aksi auth belum diimplementasikan (menyusul pada fase keamanan/finalisasi).

## [0.1.0] — 2026-12-23

### Added

- Sistem agent LaundryOS:
  - `AGENTS.md` sebagai kontrak kerja, kewenangan, dan alur eksekusi.
  - 11 definisi agent di `.agents/agents/`:
    `system-architect`, `product-manager`, `design-system-lead`, `frontend-engineer`, `backend-engineer`, `database-engineer`, `security-engineer`, `qa-engineer`, `devops-engineer`, `ai-engineer`, `technical-writer`.
  - 27 skill modular di `.agents/skills/`:
    - Fondasi/backend: `laundryos-architecture`, `laundryos-database`, `laundryos-api`, `laundryos-auth-rbac`, `laundryos-security`.
    - Domain: `laundryos-order-pricing`, `laundryos-workflow`, `laundryos-qr-receipt`, `laundryos-payments-finance`, `laundryos-inventory`, `laundryos-quality-control`, `laundryos-dashboard-reports`, `laundryos-notifications-audit`, `laundryos-master-data`, `laundryos-administration`.
    - Frontend/desain: `laundryos-frontend-architecture`, `laundryos-design-system`, `laundryos-typography`, `laundryos-animation-interaction`, `laundryos-ux-writing`, `laundryos-accessibility`, `laundryos-responsive-layout`.
    - Lintas disiplin: `laundryos-ai-assistant`, `laundryos-performance`, `laundryos-testing`, `laundryos-devops`, `laundryos-documentation`.
- Dokumentasi:
  - `PRD.md`, `README.md`, `AGENTS.md`.
  - `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/API.md`.
  - `docs/DESIGN_SYSTEM.md`, `docs/TYPOGRAPHY.md`, `docs/ANIMATION_GUIDELINES.md`, `docs/WRITING_STYLE_GUIDE.md`.
  - `docs/AI_ASSISTANT.md`, `docs/SECURITY.md`, `docs/TESTING.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`.

### Decisions

- Modular monolith Next.js App Router + Supabase.
- Operasi multi-tabel memakai RPC PostgreSQL transaksional.
- QR token: hash SHA-256 untuk lookup + ciphertext AES-256-GCM untuk reprint.
- Additive schema: `expenses` cancel fields, `order_qr_codes.token_ciphertext`, QC snapshot/foto/damage/stain, `profiles.employment_status` + `profiles.email`, `customers.phone_normalized`, `idempotency_keys`.
- Maksimal satu item `PER_KG` per pesanan untuk mencegah berat yang sama ditagih berulang.
- Permission matrix diperjelas dengan permission code; beberapa aksi sensitif OWNER-only.
- Definisi metrik keuangan MVP: revenue, cash received, outstanding receivables, expenses, gross profit estimate, net profit estimate.
- QC gate berlaku untuk PACKAGING, READY_FOR_PICKUP, dan COMPLETED.
- AI Assistant berstatus opsional pasca-MVP di balik feature flag; bukan bagian MVP.

### Notes

- Belum ada kode aplikasi yang diimplementasikan; repository ini berisi sistem agent dan dokumentasi.
- ADR lengkap akan dibuat di `docs/adr/` saat implementasi dimulai.
