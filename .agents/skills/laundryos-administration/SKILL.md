---
name: laundryos-administration
description: Aturan administrasi LaundryOS untuk manajemen karyawan, assign role, aktivasi akun, riwayat aktivitas, dan business settings yang aman serta teraudit.
---

# LaundryOS Administration

## Skill Name

`laundryos-administration`

## Description

Skill ini mengatur manajemen karyawan (pembuatan akun, edit, assign role, aktivasi/deaktivasi, aktivitas) dan pengaturan bisnis (nama, logo, alamat, kontak, timezone, mata uang, format nota, format nomor pesanan, due date default, checklist QC, preferensi operasional).

## Purpose

Memastikan hanya OWNER yang dapat mengelola akun dan konfigurasi bisnis, akun dibuat aman, dan perubahan konfigurasi tidak merusak data historis.

## Project Context

Karyawan tidak dapat membuat akun sendiri. Akun dibuat OWNER via Supabase Admin API di server. Role default OWNER/ADMIN/OPERATOR. Settings disimpan di `business_settings` (key-value JSONB). Currency default IDR, timezone default Asia/Jakarta. AI Assistant bukan bagian MVP.

## Scope and Responsibilities

Mencakup:

- Create/edit employee, assign role, activate/deactivate.
- Guard owner terakhir dan self-deactivation.
- Riwayat aktivitas karyawan (dari audit/transaksi).
- Business settings: validasi, default, audit, upload logo.
- Integrasi settings ke order, nota, notifikasi, QC, inventory.

Tidak mencakup detail permission check (`laundryos-auth-rbac`) atau tampilan UI umum.

## Core Principles

1. **Owner-only** — seluruh administrasi memerlukan `employees.manage` / `settings.manage`.
2. **No self-signup** — akun hanya dibuat owner.
3. **Protect the last owner** — tidak boleh menonaktifkan/demote OWNER aktif terakhir.
4. **Typed settings** — setiap key punya schema, default, dan validasi.
5. **Settings are not secrets** — jangan simpan API key/password di business_settings.
6. **Changes are audited** — old/new values untuk setiap perubahan.
7. **Historical stability** — perubahan settings tidak mengubah transaksi historis.

## Technical Standards

### Employee

- Field: `full_name`, `email` (denormalisasi dari `auth.users`, unik case-insensitive, sinkron saat create/update), `phone?`, `role_id`, `employment_status` (`ACTIVE`, `INACTIVE`, `ON_LEAVE`), `is_active` (account), timestamps. PRD meminta employment status dan account status; tambahkan `employment_status` (ADR) dan `email` (ADR) pada `profiles`.
- Create flow (server-only):
  1. `requirePermission(ctx, 'employees.manage')`.
  2. Validasi Zod (email, nama, role valid).
  3. `supabase.auth.admin.createUser({ email, password?, email_confirm: true })` — gunakan undangan/reset password agar karyawan menetapkan password sendiri; jangan menampilkan password di log.
  4. Insert `profiles` dengan `role_id`, `is_active=true`.
  5. Audit `employee.created`; notifikasi.
  6. Jika insert profil gagal, kompensasi: disable/delete auth user yang baru dibuat dan laporkan error.
- Edit: nama, telepon, employment status, role. Perubahan role hanya OWNER; audit old/new.
- Deactivate: `is_active=false` + ban/disable auth user; sesi berikutnya ditolak. Tidak boleh menonaktifkan diri sendiri atau OWNER aktif terakhir.
- Tidak ada hard delete akun yang memiliki histori; nonaktifkan.
- Reset password: kirim email reset via Supabase; OWNER tidak melihat password.
- Activity: ambil dari `audit_logs` + transaksi terkait (status, QC, payment) dengan filter tanggal, paginated.
- Rekap pekerjaan selesai: jumlah order yang ditransisikan ke COMPLETED oleh karyawan (dari history/audit) per periode.

### Business Settings

Gunakan key berikut (JSONB value):

| Key | Tipe | Default | Validasi |
|---|---|---|---|
| `business.name` | string | `"LaundryOS"` | 1–120 |
| `business.logo_path` | string/null | null | path storage tervalidasi |
| `business.address` | string | `""` | max 500 |
| `business.phone` | string | `""` | max 30 |
| `business.email` | string | `""` | email valid |
| `locale.timezone` | string | `"Asia/Jakarta"` | IANA valid; perubahan hanya sebelum go-live atau dengan audit khusus |
| `locale.currency` | string | `"IDR"` | MVP hanya `IDR` |
| `order.number_format` | string | `"LDR-{YYYYMMDD}-{SEQ:4}"` | token diizinkan; perubahan tidak mengubah nomor lama |
| `order.default_due_hours` | integer | `48` | 1–720 |
| `receipt.format` | object | `{ paper: "80mm", show_logo: true, show_qr: true, footer: "Terima kasih" }` | schema Zod |
| `qc.default_template_id` | uuid/null | template default | harus template aktif |
| `inventory.allow_negative_stock` | boolean | `false` | hanya OWNER |
| `pricing.rounding` | string | `"ROUND_HALF_UP"` | enum didukung |
| `notifications.due_soon_hours` | integer | `24` | 1–168 |
| `ai_assistant_enabled` | boolean | `false` | hanya boleh true jika scope AI disetujui |

- `GET /settings` OWNER; `PATCH /settings` OWNER; validasi per key, tolak key tak dikenal.
- Update settings dalam transaksi + audit old/new.
- Logo: bucket `business-assets` (public read aman untuk logo) atau private + signed URL; validasi MIME `image/png|jpeg|webp|svg` (SVG disarankan ditolak karena XSS; gunakan PNG/WebP), ukuran maks 1 MB, nama acak.
- Jangan menyimpan kredensial, service key, atau token di settings.

## Implementation Guidelines

- Endpoint karyawan sesuai PRD §9.11; status endpoint `PATCH /employees/:id/status` menerima `{ is_active, reason? }`; audit.
- Role assignment divalidasi terhadap tabel `roles`; tidak boleh membuat role baru dari UI MVP.
- Gunakan `admin.ts` hanya di service karyawan; jangan pernah di client.
- Activity endpoint: `GET /employees/:id/activity?start_date=&end_date=&page=`.
- Settings dibaca melalui service `getSettings()` yang menggabungkan default + override DB, di-cache per request.
- Perubahan `order.number_format` hanya berlaku untuk order baru.
- Perubahan `locale.timezone` setelah ada data dapat mengubah batas hari laporan; wajib konfirmasi + audit + dokumentasi.

## Business Rules

- FR-011, FR-015, AC-010.
- Hanya OWNER yang dapat create/edit/assign role/activate/deactivate karyawan.
- Admin dan operator tidak dapat mengubah role/permission siapa pun.
- Owner aktif terakhir tidak dapat dinonaktifkan/didemote.
- Karyawan nonaktif tidak dapat login.
- Settings hanya OWNER; perubahan kritis (timezone, format nomor, due date, stok negatif, QC template) tercatat audit.
- Tidak ada payroll pada MVP.

## Security Considerations

- Service role key hanya server; `createUser` tidak boleh dipanggil dari client.
- Password tidak pernah dibuat/diketahui owner; gunakan reset password/undangan.
- Cegah privilege escalation: validasi role ID, tolak perubahan role oleh non-owner, audit.
- Rate limit create employee/reset password.
- Upload logo: validasi MIME/ukuran, tolak SVG, jangan izinkan path traversal.
- Settings bukan tempat menyimpan secret.

## Performance Considerations

- `GET /employees` paginated dengan filter role/status; index `profiles(role_id)`, `profiles(is_active)`.
- Activity query memakai index audit `user_id, created_at desc` dan pagination.
- Settings di-cache per request; jangan query setiap komponen.
- Logo dioptimalkan dan disajikan dengan cache statis.

## Accessibility Considerations

Form karyawan dan settings harus memiliki label, error per field, dan konfirmasi untuk perubahan berisiko. Status aktif/nonaktif ditampilkan sebagai teks. Upload logo menyediakan alternatif teks dan preview yang dapat diakses.

## Anti-Patterns

- Registrasi karyawan mandiri.
- Menyimpan password karyawan di tabel aplikasi.
- Menghapus akun yang punya histori.
- Menonaktifkan owner terakhir.
- Hardcode nama bisnis/due date/format nomor.
- Menyimpan service role/AI key di `business_settings`.
- Mengizinkan admin mengubah settings atau role.
- Mengubah timezone tanpa audit.

## Required Workflow

1. Definisikan schema employee/settings + default.
2. Implementasi create employee dengan kompensasi dan audit.
3. Implementasi guard owner terakhir + deaktivasi.
4. Implementasi settings service + validasi + upload logo.
5. Integrasikan settings ke order/nota/notifikasi/QC.
6. Test AC-010, privilege escalation, settings, audit.

## Testing Requirements

- Integration: owner create employee dengan role; profil + auth user dibuat; audit.
- Security: admin/operator create/assign role -> 403; operator ubah profil sendiri -> 403.
- Guard: nonaktifkan owner terakhir ditolak; nonaktifkan diri sendiri ditolak.
- Integration: deaktivasi membuat sesi berikutnya ditolak.
- Settings: validasi tiap key, key tak dikenal ditolak, audit old/new.
- Upload logo: MIME palsu/oversize/SVG ditolak.
- Settings memengaruhi order baru (due date, format nomor) tanpa mengubah order lama.

## Acceptance Criteria

- AC-010 terpenuhi.
- Hanya OWNER yang dapat mengelola karyawan dan settings.
- Owner terakhir terlindungi.
- Semua perubahan settings tervalidasi dan teraudit.
- Settings dipakai oleh fitur terkait tanpa hardcode.
- Tidak ada password/secret di tabel aplikasi.

## Deliverables

- Service/endpoint karyawan + settings, upload logo, seed settings.
- Test unit/integration.
- Update `docs/API.md`, `docs/SECURITY.md`, changelog.

## Definition of Done

- Test otorisasi, guard, settings, upload lulus.
- Review `security-engineer` selesai.
- Tidak ada hardcode konfigurasi bisnis.
- Dokumen dan changelog diperbarui.

## Related Skills

`laundryos-auth-rbac`, `laundryos-security`, `laundryos-qr-receipt`, `laundryos-quality-control`, `laundryos-order-pricing`, `laundryos-database`.
