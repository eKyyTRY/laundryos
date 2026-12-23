---
name: laundryos-auth-rbac
description: Standar autentikasi dan RBAC LaundryOS dengan Supabase Auth, profiles, permission code, proteksi route, dan otorisasi server untuk OWNER, ADMIN, OPERATOR.
---

# LaundryOS Auth & RBAC

## Skill Name

`laundryos-auth-rbac`

## Description

Skill ini mengatur login, logout, sesi, reset password, aktivasi/deaktivasi akun, role dan permission, proteksi route, serta verifikasi otorisasi di server untuk tiga role LaundryOS.

## Purpose

Memastikan hanya pengguna aktif dengan role dan permission yang tepat dapat mengakses data dan operasi, tanpa mengandalkan penyembunyian menu di frontend.

## Project Context

Supabase Auth mengelola password dan sesi. Tabel aplikasi: `profiles`, `roles`, `permissions`, `role_permissions`. Role default: `OWNER`, `ADMIN`, `OPERATOR`. Tidak ada registrasi mandiri; akun dibuat OWNER melalui Supabase Admin API di server.

## Scope and Responsibilities

Mencakup:

- Login/logout, session refresh, forgot/reset password.
- Pembuatan akun karyawan dan profil.
- Role/permission seed dan pengecekan server.
- Aktivasi/deaktivasi akun.
- Route protection dan UI gating.
- Audit akses dan perubahan role.

Tidak mencakup detail halaman karyawan (lihat `laundryos-administration`) atau kebijakan keamanan umum (`laundryos-security`).

## Core Principles

1. **No self-registration** — signup publik dinonaktifkan.
2. **Server-side authority** — permission diperiksa di service/route/RPC.
3. **Deny by default** — tidak ada permission = tolak.
4. **Active user only** — `profiles.is_active=false` menolak akses walau sesi masih ada.
5. **Least privilege** — role hanya diberi permission yang dibutuhkan.
6. **Frontend is UX only** — menu/route guard tidak dianggap keamanan.
7. **Auditable** — perubahan role, status akun, dan akses ditolak penting dicatat.

## Technical Standards

### Permission Codes

| Code | Owner | Admin | Operator |
|---|---|---|---|
| `dashboard.view` | Ya | Ya | Ya |
| `dashboard.financial.view` | Ya | Tidak | Tidak |
| `orders.view` | Ya | Ya | Ya (detail terbatas) |
| `orders.create` | Ya | Ya | Tidak |
| `orders.update` | Ya | Ya | Tidak |
| `orders.cancel` | Ya | Ya | Tidak |
| `orders.correct` | Ya | Tidak | Tidak |
| `orders.recalculate` | Ya | Ya | Tidak |
| `customers.view` | Ya | Ya | Ya (terbatas) |
| `customers.manage` | Ya | Ya | Tidak |
| `services.view` | Ya | Ya | Ya |
| `services.manage` | Ya | Tidak | Tidak |
| `workflow.view` | Ya | Ya | Ya |
| `workflow.transition` | Ya | Ya | Ya |
| `workflow.correct` | Ya | Tidak | Tidak |
| `payments.view` | Ya | Ya | Tidak |
| `payments.manage` | Ya | Ya | Tidak |
| `payments.verify` | Ya | Ya | Tidak |
| `payments.reverse` | Ya | Tidak | Tidak |
| `expenses.view` | Ya | Ya | Tidak |
| `expenses.create` | Ya | Ya | Tidak |
| `expenses.manage` | Ya | Tidak | Tidak |
| `inventory.view` | Ya | Ya | Ya |
| `inventory.manage` | Ya | Tidak | Tidak |
| `employees.view` | Ya | Tidak | Tidak |
| `employees.manage` | Ya | Tidak | Tidak |
| `qc.view` | Ya | Ya | Ya |
| `qc.perform` | Ya | Ya | Ya |
| `reports.operational.view` | Ya | Ya | Tidak |
| `reports.financial.view` | Ya | Tidak | Tidak |
| `reports.export` | Ya | Ya | Tidak |
| `settings.view` | Ya | Tidak | Tidak |
| `settings.manage` | Ya | Tidak | Tidak |
| `audit.view` | Ya | Tidak | Tidak |
| `notifications.view` | Ya | Ya | Ya |
| `qr.scan` | Ya | Ya | Ya |
| `ai.use` (opsional pasca-MVP) | Ya | Ya | Tidak |

Catatan: `payments.reverse`, `workflow.correct`, `orders.correct`, `expenses.manage`, `services.manage`, `inventory.manage` sengaja OWNER-only karena berdampak finansial/histori. Admin `expenses.create` + view sesuai matrix "Limited".

### Permission Check

```ts
export async function requirePermission(ctx: AuthContext, code: PermissionCode) {
  if (!ctx.isActive) throw new AppError('ACCOUNT_INACTIVE', 403, 'Akun tidak aktif.');
  if (!ctx.permissions.has(code)) throw new AppError('FORBIDDEN', 403, 'Anda tidak memiliki akses.');
}
```

- `getAuthContext()` mengambil user dari Supabase server client, membaca profil + role + permission dari database (bukan dari cookie/klaim yang bisa dipalsukan).
- Jika profil tidak ada atau nonaktif -> tolak.
- Permission check wajib di service; route handler juga boleh check cepat untuk fail-fast.
- Untuk operator, detail order dibatasi: hanya field operasional (nomor, pelanggan terbatas, item, berat, catatan pengerjaan, status, due date); tanpa data pembayaran, diskon, atau catatan internal sensitif.

### Session & Route Protection

- `src/proxy.ts` (Next.js 16, menggantikan `middleware.ts`) me-refresh sesi Supabase dan redirect user belum login dari area dashboard.
- Proxy tidak boleh menjadi satu-satunya otorisasi; setiap page/action/route tetap memeriksa sesi + permission.
- Halaman `/login` dan `/forgot-password` mengarahkan user aktif ke dashboard.
- Logout menghapus sesi server dan redirect ke login.
- Session cookie `HttpOnly`, `Secure`, `SameSite=Lax` (mengikuti Supabase SSR).

### Account Lifecycle

- OWNER membuat akun via Supabase Admin API (`auth.admin.createUser`) di server, lalu membuat `profiles` dengan `role_id`.
- Jika pembuatan profil gagal setelah auth user dibuat, lakukan kompensasi (hapus/disable auth user) atau tandai untuk rekonsiliasi; jangan meninggalkan akun tanpa profil.
- Deaktivasi: set `is_active=false` dan ban/disable auth user; sesi aktif harus ditolak pada request berikutnya.
- Tidak boleh menonaktifkan OWNER aktif terakhir atau menurunkan role OWNER terakhir.
- Reset password melalui email Supabase; OWNER tidak dapat melihat password karyawan.

## Implementation Guidelines

- Simpan `roles` dan `permissions` sebagai data; jangan hardcode `role === 'OWNER'` untuk aturan baru. Gunakan permission code.
- Helper UI `Can({ permission, children })` hanya untuk UX; data tetap difilter server.
- Untuk query dengan service role, tetap panggil `requirePermission` sebelum eksekusi.
- RLS policy menggunakan helper `private.has_permission(code)` dan `private.is_active_user()`.
- Log penolakan akses sensitif (tanpa token) untuk investigasi.
- Perubahan permission/role harus melalui migration/seed dan audit.

## Business Rules

- Karyawan tidak dapat membuat akun sendiri.
- Admin tidak dapat mengubah pengaturan kritis keuangan atau hak akses owner.
- Operator tidak dapat mengakses laporan keuangan, pengaturan bisnis, karyawan, audit, pembayaran, atau pengeluaran.
- Role tidak boleh diubah sendiri oleh non-OWNER.
- Akun nonaktif harus ditolak walau kredensial benar.

## Security Considerations

- Password hanya di Supabase Auth; jangan menyimpan hash/password di tabel aplikasi.
- Jangan mengirim role/permission dari client sebagai sumber kebenaran.
- Lindungi endpoint pembuatan karyawan dengan `employees.manage` + rate limit + audit.
- Jangan membocorkan apakah email terdaftar pada pesan reset password.
- Service role key hanya server; `admin.ts` wajib `server-only`.
- Cegah session fixation dan pastikan cookie di-refresh dengan benar.

## Performance Considerations

- Cache permission per request, bukan query berulang di setiap komponen.
- Query profil + role + permission dalam satu RPC/view.
- Middleware hanya refresh sesi dan redirect ringan; hindari query berat.
- Index `profiles(role_id)`, `role_permissions(role_id)`, `role_permissions(permission_id)`.

## Accessibility Considerations

Form login/reset harus memiliki label, pesan error yang terkait field, fokus otomatis ke error pertama, dan tidak mengandalkan warna saja. Pesan penolakan akses harus jelas dan menyediakan tautan kembali.

## Anti-Patterns

- Menyembunyikan tombol/menu sebagai pengamanan.
- `if (role === 'ADMIN')` tersebar tanpa permission code.
- Mempercayai role dari localStorage/cookie non-HttpOnly.
- Registrasi publik aktif tanpa keputusan produk.
- Menghapus auth user yang memiliki histori transaksi.
- Menonaktifkan owner terakhir.
- Mengembalikan data keuangan ke operator karena UI tidak menampilkannya.

## Required Workflow

1. Identifikasi aktor, permission code, dan resource.
2. Pastikan permission ada di seed/migration dan role mapping.
3. Implementasi `requirePermission` di service + filter field untuk role terbatas.
4. Tambahkan route guard UX dan RLS policy bila perlu.
5. Tulis test role matrix, inactive user, dan akses langsung URL/API.
6. Update `docs/SECURITY.md` dan changelog.

## Testing Requirements

- Login sukses/gagal, logout, reset password, sesi kedaluwarsa.
- User nonaktif ditolak walau sesi valid.
- Matriks OWNER/ADMIN/OPERATOR untuk setiap endpoint sensitif.
- Operator akses langsung `/finance`, `/settings`, `/employees`, `/audit` -> 403.
- Admin tidak bisa reverse payment, ubah settings, kelola employee, atau ubah role.
- Perubahan role/status akun tercatat audit.
- RLS test dengan JWT tiap role.

## Acceptance Criteria

- AC-001 dan AC-010 terpenuhi.
- Semua permission code ter-seed dan teruji.
- Tidak ada endpoint sensitif yang hanya dilindungi UI.
- Akun nonaktif tidak dapat mengakses data.
- Owner terakhir tidak dapat dinonaktifkan.
- Audit perubahan akses tersedia.

## Deliverables

- Seed role/permission, helper auth, proxy sesi, route guard.
- Service manajemen akun dan test matrix.
- Update `docs/SECURITY.md`, `docs/API.md`, changelog.

## Definition of Done

- Semua test role matrix lulus.
- Review `security-engineer` selesai.
- RLS dan server check konsisten.
- Tidak ada hardcoded role untuk aturan baru.
- Dokumentasi permission sinkron.

## Related Skills

`laundryos-security`, `laundryos-api`, `laundryos-administration`, `laundryos-database`, `laundryos-architecture`.
