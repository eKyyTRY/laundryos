---
name: laundryos-security
description: Standar keamanan LaundryOS untuk threat model, RLS, service role, validasi input, rate limit, upload, audit, secrets, header, dan perlindungan data pelanggan serta keuangan.
---

# LaundryOS Security

## Skill Name

`laundryos-security`

## Description

Skill ini menetapkan kontrol keamanan aplikasi LaundryOS dari sisi server, database, file, dan deployment, termasuk threat model, otorisasi, RLS, manajemen rahasia, rate limiting, audit, dan perlindungan data pribadi.

## Purpose

Mencegah akses tidak sah, kebocoran data, manipulasi transaksi keuangan, duplikasi pembayaran, penyalahgunaan QR, dan perubahan histori.

## Project Context

LaundryOS menyimpan data pelanggan (nama, telepon, alamat), transaksi keuangan, stok, karyawan, dan audit. Aplikasi memakai Supabase Auth/Database/Storage. Semua endpoint internal memerlukan sesi. Service role hanya server. Security Engineer memiliki hak veto rilis.

## Scope and Responsibilities

Mencakup:

- Threat model dan kontrol keamanan lintas modul.
- Review auth/RBAC/RLS, payment, QR, upload, export, AI.
- Manajemen secrets dan konfigurasi deployment.
- Rate limiting, header keamanan, CSRF, XSS, SQL injection.
- Audit log dan redaksi data.
- Backup dan perlindungan data.

Tidak mencakup detail implementasi fitur; kontrol diterapkan di skill terkait.

## Core Principles

1. **Zero trust pada input** — validasi dan otorisasi di server.
2. **Least privilege** — role, grant database, bucket, dan API key minimal.
3. **Defense in depth** — UI, service, RLS, constraint, audit berlapis.
4. **Secure by default** — tolak akses tanpa izin; bucket private; cookie aman.
5. **No secrets in client/log** — service role, QR key, AI key hanya server.
6. **Immutable financial history** — koreksi lewat reversal/koreksi beralasan.
7. **Fail closed** — jika pengecekan auth/error ragu, tolak.

## Technical Standards

- Semua endpoint internal: sesi valid + `is_active` + permission server.
- RLS aktif untuk tabel di schema `public`; policy diuji untuk anon/authenticated tiap role.
- `SUPABASE_SERVICE_ROLE_KEY`, `QR_TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, `AI_*` tidak pernah `NEXT_PUBLIC_*`.
- `admin.ts` memakai `import 'server-only'`; tidak boleh diimpor komponen client.
- Input Zod: batas panjang, format, angka, enum; tolak field tak dikenal pada operasi sensitif.
- Query database memakai Supabase query builder/RPC berparameter; tidak ada string SQL dari input.
- XSS: render teks sebagai text node; `dangerouslySetInnerHTML` dilarang tanpa sanitasi ketat.
- CSRF: cookie `SameSite=Lax`/`HttpOnly`/`Secure`; mutasi hanya POST/PATCH/DELETE; Server Action origin check; Route Handler memeriksa origin untuk request mutasi.
- Header: CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`/`frame-ancestors 'none'`, HSTS di production.
- Rate limit: auth via Supabase, payment/reversal, QR resolve, export, upload, AI, employee creation.
- File upload: whitelist MIME + ekstensi, batas ukuran, validasi magic bytes bila memungkinkan, nama acak, bucket private, signed URL.
- Audit: actor, action, entity, timestamp, old/new values teredaksi, IP; append-only.
- Secret rotation dan akses environment tercatat di runbook.

## Implementation Guidelines

### Threat Model Ringkas

| Ancaman | Contoh | Kontrol |
|---|---|---|
| Broken access control | Operator buka `/finance` atau API payments | Permission server, RLS, test matrix |
| IDOR | Admin A mengubah order/QR milik resource lain | Cek kepemilikan/resource + role; single tenant tetap validasi ID |
| Manipulasi harga | Client mengirim `total_amount` murah | Server hitung ulang; abaikan total client |
| Duplicate payment | Double click/retry membuat 2 pembayaran | Idempotency key + unique constraint + RPC |
| Overpayment | Bayar melebihi tagihan | Validasi net paid <= total |
| Payment tampering | Edit pembayaran verified | Immutable; reversal beralasan |
| QR guessing/leak | Token ditebak atau dibagikan | Token acak 256-bit, hash + ciphertext, revoke, auth page |
| Negative stock | Stock out melebihi saldo | Row lock + check; setting owner |
| Privilege escalation | Admin buat OWNER | `employees.manage` owner-only + audit |
| XSS | Catatan berisi script | React escaping, tanpa HTML mentah |
| SQL injection | Search berisi SQL | Query builder/RPC parameter |
| Secret leak | Service key di bundle | `server-only`, env audit, secret scan |
| Prompt injection (AI) | Minta AI bocorkan data/ubah transaksi | Tool allowlist, read-only, authz, no free SQL |

### Pola Implementasi

- Setiap service menerima `AuthContext` dari server; jangan menerima `role`/`userId` dari body.
- Sebelum operasi `admin`/service role, panggil `requirePermission`.
- Untuk resource tunggal, cek `order_id`/`payment_id` ada dan sesuai lingkup; jangan mengandalkan UI.
- Gunakan `safeParse` dan kembalikan field errors; jangan echo seluruh payload.
- Untuk upload: validasi di server action/route, simpan path di DB, jangan percaya nama file client.
- Untuk export: cek permission + filter yang sama dengan tampilan; audit ekspor.
- Untuk error: pesan generik untuk 401/403/404 agar tidak membocorkan keberadaan data.
- Untuk log: redaksi telepon/email/alamat; jangan log token/password/reference sensitif.

## Business Rules

- BR-009: transaksi keuangan tidak boleh dihapus.
- BR-011: semua operasi sensitif butuh otorisasi server.
- BR-014: pembayaran digital diverifikasi manual.
- BR-015: idempotency untuk transaksi penting.
- BR-007: pembatalan wajib alasan; reversal wajib alasan.
- BR-013: koreksi pesanan selesai hanya lewat mekanisme khusus owner + audit.

## Security Considerations

- Review wajib untuk perubahan: auth, RBAC, payment, reversal, QR, upload, export, settings, AI.
- Dependency baru: evaluasi lisensi, maintenance, ukuran, CVE; kunci versi.
- Jangan menyimpan data kartu pembayaran; MVP tidak memproses kartu.
- Backup dienkripsi dan akses dibatasi; restore diuji.
- Incident response: identifikasi, containment, rotasi secret, audit, komunikasi, postmortem.

## Performance Considerations

- Rate limiter tidak boleh menjadi bottleneck; gunakan penyimpanan cepat/DB terindex.
- Audit log ditulis dalam transaksi yang sama; hindari trigger berat yang memblokir write.
- Validasi file dilakukan sebelum upload penuh bila memungkinkan.
- Jangan memuat seluruh data untuk filtering permission di memori.

## Accessibility Considerations

Pesan error keamanan harus jelas, tidak hanya kode, dan dapat dibaca screen reader. Halaman akses ditolak harus menyediakan navigasi kembali.

## Anti-Patterns

- Service role key di `NEXT_PUBLIC_*` atau komponen client.
- `select('*')` lalu memfilter role di UI.
- `dangerouslySetInnerHTML` untuk catatan pelanggan.
- Menonaktifkan RLS karena "sudah dicek di aplikasi".
- Menyimpan token QR/plaintext password di log.
- Endpoint export tanpa cek permission/filter.
- Mengizinkan `role` dari body registrasi/profil.
- Mengabaikan error otorisasi demi UX.

## Required Workflow

1. Identifikasi aset, aktor, dan permukaan serangan.
2. Petakan kontrol yang sudah ada dan celahnya.
3. Terapkan kontrol di layer paling dekat data + service.
4. Tambahkan test negatif: tanpa sesi, role salah, input jahat, duplikasi, IDOR.
5. Review temuan dan severity; perbaiki critical/high sebelum rilis.
6. Update `docs/SECURITY.md`, ADR, dan changelog.

## Testing Requirements

- Matriks role untuk seluruh endpoint sensitif.
- RLS test dengan JWT anon/operator/admin/owner/nonaktif.
- IDOR: akses ID yang tidak sesuai izin.
- Payment: overpayment, duplicate, edit verified, reversal tanpa alasan.
- QR: token invalid, revoked, diakses tanpa login.
- Upload: MIME palsu, file terlalu besar, path traversal.
- Rate limit dan header keamanan.
- Dependency/secret scan di CI.

## Acceptance Criteria

- Tidak ada temuan critical/high terbuka.
- Semua endpoint sensitif lolos test otorisasi negatif.
- RLS aktif dan teruji.
- Tidak ada secret di bundle client/repository.
- Audit log tidak dapat diubah user aplikasi.
- QR dan pembayaran memenuhi kontrol di atas.

## Deliverables

- Threat model dan checklist review.
- Temuan keamanan + bukti + status.
- Test keamanan.
- Update `docs/SECURITY.md` dan runbook.

## Definition of Done

- Review keamanan selesai untuk perubahan terkait.
- Temuan critical/high tertutup.
- Test keamanan lulus di CI.
- Tidak ada penyimpangan dari kontrol wajib tanpa ADR.
- Release gate keamanan ditandatangani.

## Related Skills

`laundryos-auth-rbac`, `laundryos-api`, `laundryos-database`, `laundryos-qr-receipt`, `laundryos-payments-finance`, `laundryos-devops`, `laundryos-ai-assistant`.
