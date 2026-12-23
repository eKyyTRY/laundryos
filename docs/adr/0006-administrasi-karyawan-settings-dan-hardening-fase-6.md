# ADR-0006 — Administrasi karyawan, business settings, cron, dan hardening Fase 6

- **Status:** Accepted
- **Tanggal:** 2026-12-23
- **Pemilik:** system-architect
- **Reviewer:** backend-engineer, database-engineer, security-engineer, devops-engineer, product-manager

## Context

Fase 6 — Finalization melengkapi administrasi karyawan (buat akun, assign role, aktivasi, reset password, riwayat aktivitas), business settings bertipe dengan audit, job terjadwal (pengingat jatuh tempo dan pembersihan idempotency key), serta hardening keamanan dan kesiapan rilis. Skill `laundryos-administration` dan `laundryos-security` mewajibkan seluruh operasi hanya OWNER, proteksi owner aktif terakhir, larangan password default, validasi upload logo, dan audit old/new.

## Decision

1. **Siklus hidup karyawan di database + Supabase Admin API**
   - Migration `20261223000009_phase6_admin_settings_rpcs.sql` menambahkan RPC `create_employee_profile`, `update_employee`, `set_employee_status` (semua `employees.manage`), helper `employee_json`, `is_role_owner`, `active_owner_count`.
   - `employee.service` memvalidasi Zod, memeriksa role, membuat akun Auth via `createAdminSupabaseClient().auth.admin.createUser({ email, email_confirm: true })` **tanpa password default**, lalu memanggil RPC. Bila RPC gagal, akun Auth dihapus sebagai kompensasi.
   - Guard database: OWNER aktif terakhir tidak dapat didemote/dinonaktifkan; pengguna tidak dapat menonaktifkan akun sendiri; tidak ada hard delete (nonaktifkan akun).
   - Nonaktif/aktif menyinkronkan ban Auth (`updateUserById` `ban_duration`) secara best-effort; otorisasi tetap ditegakkan oleh `profiles.is_active` di `getAuthContext` dan login.
   - Reset password mengirim tautan Supabase ke email karyawan; OWNER tidak pernah melihat password.
   - Aktivitas karyawan menggabungkan `audit_logs` (paginated, filter tanggal) dengan rekap operasional (pesanan diterima, perubahan status, pesanan selesai, QC, pembayaran diverifikasi).

2. **Business settings bertipe dengan whitelist RPC**
   - RPC `save_business_settings(settings, reason)` (`settings.manage`) hanya menerima key yang dapat diubah di MVP: `business.name/address/phone/email`, `order.number_format`, `order.default_due_hours`, `receipt.format`, `notifications.due_soon_hours`, `qc.default_template_id`. Key tak dikenal ditolak `VALIDATION_ERROR`. Setiap key divalidasi di Zod dan database, dinormalisasi, lalu ditulis atomik dengan audit `settings.update` berisi old/new dan alasan.
   - Key kebijakan khusus (`locale.*`, `inventory.allow_negative_stock`, `pricing.rounding`, `ai_assistant_enabled`) tetap dibaca sebagai preferensi terkunci dan tidak termasuk whitelist; stok negatif tetap dikelola lewat RPC `set_inventory_negative_policy`.
   - Logo: RPC `set_business_logo_path` memvalidasi path `logo/<acak>.(png|jpg|jpeg|webp)`; upload memakai bucket `business-assets` (public read untuk logo), validasi MIME + magic bytes PNG/JPEG/WebP, ukuran maks 1 MB, menolak SVG, nama acak `randomUUID`, hapus file lama best-effort. Service role untuk Storage hanya dipakai setelah `requirePermission("settings.manage")`.
   - `getSettings()` menggabungkan default + override DB dan di-cache per request (`React.cache`). `getBusinessProfile` dan `getDefaultDueHours` tetap kompatibel.
   - Integrasi settings: nota memakai `receipt.format` (paper 58/80mm, show_logo, show_qr, footer, logo), `start_quality_check` memprioritaskan `qc.default_template_id` (template spesifik layanan tetap lebih tinggi, fallback template global tertua), `generate_order_reminders`/`generate_all_order_reminders` memakai `notifications.due_soon_hours` (1–168, default 24), `generate_order_number` dan `order.default_due_hours` sudah memakai setting.

3. **Cron dan health**
   - RPC `generate_all_order_reminders` (membuat notifikasi untuk semua profil aktif pemegang `notifications.view`, dedup per penerima per order per hari `Asia/Jakarta`) dan `cleanup_expired_idempotency_keys` hanya di-grant ke `service_role`.
   - Route `GET/POST /api/cron/reminders` dilindungi `Authorization: Bearer <CRON_SECRET>` dengan perbandingan timing-safe, rate limit 30/menit, idempotent, dan mencatat ringkasan hasil sebagai log JSON terstruktur (tanpa PII).
   - Route `GET /api/health` publik terbatas (status, environment, waktu; tanpa detail database/secret).

4. **Hardening keamanan**
   - Header CSP (memperbolehkan origin Supabase terkonfigurasi), `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`; HSTS hanya di production; header lama tetap ada.
   - `proxy.ts` menolak mutasi `/api/v1/*` dengan header `Origin` lintas host; `/api/health` dan `/api/cron` dikecualikan dari redirect sesi.
   - Rate limit in-memory ditambahkan pada pembuatan/verifikasi/penolakan/reversal pembayaran, resolve QR, upload foto QC, upload logo, ekspor laporan (sudah ada), pembuatan karyawan, reset password, dan cron.

## Consequences

- Hanya OWNER (`employees.*`, `settings.*`) yang dapat mengelola karyawan dan settings; ADMIN/OPERATOR ditolak di service, RPC, dan RLS.
- Semua perubahan sensitif tercatat di audit log dengan old/new; perubahan settings tidak mengubah data historis (nomor pesanan lama, harga snapshot, nota lama).
- Akun Auth yang gagal diprofilkan dibersihkan; akun nonaktif tidak dapat login meski sesi lama masih tersimpan.
- Rate limit in-memory hanya efektif per instance; deployment multi-instance perlu store bersama (Redis/DB) pada iterasi berikutnya.
- Sinkronisasi ban Auth bersifat best-effort; sumber kebenaran akses tetap `profiles.is_active` yang diperiksa di setiap request.
- Bucket `business-assets` (public read) dan `qc-photos` (private) harus dibuat saat provisioning; unggah logo membutuhkan `SUPABASE_SERVICE_ROLE_KEY` di server.
- Penghapusan file Storage bersifat best-effort; kegagalan pembersihan tidak membatalkan perubahan database.

## Alternatives

- **Menyimpan password awal yang dibuat OWNER:** ditolak; skill melarang password default/diketahui owner. Reset password/undangan dipilih.
- **Mengizinkan update `business_settings` langsung dari client:** ditolak; semua tulis melalui RPC dengan whitelist, validasi, dan audit.
- **Menyimpan logo sebagai base64 di database:** ditolak; membebani query dan melanggar pemisahan Storage.
- **Mengandalkan `profiles.is_active` saja tanpa ban Auth:** kurang defense-in-depth; ban tetap dicoba, namun profil tetap penjaga utama.
- **Cron tanpa secret atau memakai endpoint user:** ditolak; route cron terpisah dengan secret server dan RPC khusus `service_role`.

## References

- `PRD.md` FR-011, FR-015, AC-010, AC-012
- `docs/ARCHITECTURE.md` §12, §13
- `docs/DATABASE.md` §4.13, §8, §9
- `docs/API.md` §6.10, §6.12, §8
- `docs/SECURITY.md` §6, §7
- `docs/RUNBOOK.md`, `docs/QA_REPORT.md`, `docs/UAT_CHECKLIST.md`
- Migration `supabase/migrations/20261223000009_phase6_admin_settings_rpcs.sql`
- `.agents/skills/laundryos-administration/SKILL.md`, `laundryos-security/SKILL.md`, `laundryos-devops/SKILL.md`
