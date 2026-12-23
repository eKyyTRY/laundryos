# Security LaundryOS

**Status:** Approved  
**Authority:** `security-engineer` (hak veto)  
**Sumber terkait:** `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/API.md`

## 1. Prinsip

1. **Zero trust pada input** — validasi dan otorisasi di server.
2. **Least privilege** — role, grant database, bucket, API key minimal.
3. **Defense in depth** — UI, service, RLS, constraint, audit berlapis.
4. **Secure by default** — tolak akses tanpa izin; bucket private; cookie aman.
5. **No secrets in client/log**.
6. **Immutable financial history**.
7. **Fail closed**.

## 2. Aset yang Dilindungi

- Data pelanggan: nama, telepon, alamat, catatan.
- Data transaksi: order, item, harga, diskon, pembayaran, reversal, piutang.
- Data keuangan: pengeluaran, laporan, laba.
- Data karyawan: profil, role, status, aktivitas.
- Kredensial: password (Supabase Auth), service role key, QR encryption key, cron secret, AI key.
- Token QR pesanan.
- Audit log.

## 3. Autentikasi & Sesi

- Supabase Auth mengelola password, hash, reset password, dan sesi.
- Tidak ada registrasi publik; signup dinonaktifkan.
- Akun dibuat OWNER via Supabase Admin API di server.
- `profiles.is_active=false` menolak akses walau sesi masih ada.
- Cookie `HttpOnly`, `Secure`, `SameSite=Lax` mengikuti Supabase SSR.
- Middleware me-refresh sesi dan redirect; otorisasi tetap di service/route.
- Logout menghapus sesi.

## 4. Otorisasi (RBAC + RLS)

- Role: OWNER, ADMIN, OPERATOR. Permission code dan matrix: lihat `.agents/skills/laundryos-auth-rbac/SKILL.md`.
- `requirePermission(ctx, code)` di service; route handler boleh fail-fast.
- RLS aktif untuk semua tabel `public`.
- Helper `private.current_profile_id()`, `private.is_active_user()`, `private.has_permission(code)`.
- `audit_logs` append-only: SELECT OWNER; INSERT via RPC/trigger; tidak ada UPDATE/DELETE.
- Operator tidak dapat mengakses pembayaran, pengeluaran, laporan, pengaturan, karyawan, audit.
- Admin tidak dapat reverse payment, mengubah settings, mengelola karyawan, mengubah role, atau mengelola layanan/inventory.
- Service role hanya setelah otorisasi eksplisit; bukan jalur default.

## 5. Threat Model

| Ancaman | Contoh | Kontrol |
|---|---|---|
| Broken access control | Operator buka `/finance`/API payments | Permission server, RLS, test matrix |
| IDOR | Mengubah order/payment ID yang tidak berhak | Cek resource + permission; DTO terfilter |
| Manipulasi harga | Client kirim `total_amount` murah | Server hitung ulang; abaikan total client |
| Duplicate payment | Double click/retry | Idempotency key + unique + RPC lock |
| Overpayment | Bayar melebihi tagihan | Validasi net + pending <= total |
| Payment tampering | Edit pembayaran verified | Immutable; reversal beralasan |
| QR guessing/leak | Token ditebak/dibagikan | Token 256-bit, hash + ciphertext, auth, revoke |
| Negative stock | Stock out melebihi saldo | Row lock + check; setting owner |
| Privilege escalation | Admin buat OWNER | `employees.manage` owner-only + audit |
| XSS | Catatan berisi script | React escaping, tanpa HTML mentah |
| SQL injection | Search berisi SQL | Query builder/RPC parameter |
| CSRF | Mutasi lintas origin | SameSite, origin check, POST/PATCH/DELETE |
| Secret leak | Service key di bundle | `server-only`, env audit, secret scan |
| Prompt injection (AI) | Minta AI bocorkan data | Tool allowlist, read-only, authz |

## 6. Kontrol Teknis

### Secrets

- `SUPABASE_SERVICE_ROLE_KEY`, `QR_TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, `AI_PROVIDER_API_KEY` hanya server.
- Tidak ada `NEXT_PUBLIC_*` untuk rahasia.
- `.env*` di `.gitignore`; `.env.example` hanya placeholder.
- Rotasi terdokumentasi; QR key rotation butuh re-enkripsi/reissue token.

### Input & Output

- Zod di semua boundary: body, query, params, header idempotency.
- Tolak field tak dikenal pada operasi sensitif.
- Batasi panjang string, ukuran body, dan angka.
- Query memakai Supabase query builder/RPC berparameter.
- Render teks sebagai text node; `dangerouslySetInnerHTML` dilarang tanpa sanitasi ketat.
- Error generik untuk 401/403/404; jangan bocorkan SQL/stack.

### CSRF & Headers

- Cookie `SameSite=Lax`/`HttpOnly`/`Secure`.
- Mutasi hanya POST/PATCH/DELETE; tidak ada mutasi via GET.
- Server Action origin check; Route Handler memeriksa origin untuk mutasi.
- Header: CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`/`frame-ancestors 'none'`, HSTS production.

### Rate Limiting

- Login via Supabase; endpoint aplikasi: payment, reversal, QR resolve, export, upload, employee creation, AI.
- Limiter server-side (DB/Redis/provider); jangan andalkan client.
- Respons `429` dengan pesan yang dapat ditindaklanjuti.

### File Upload

- Whitelist MIME + ekstensi; validasi magic bytes bila memungkinkan.
- Batas ukuran: QC foto 5 MB/file, logo 1 MB.
- Nama acak; path `orders/{orderId}/qc/{uuid}.{ext}`.
- Bucket `qc-photos` private; signed URL jangka pendek.
- Tolak SVG untuk logo upload pengguna (risiko XSS).
- Hapus file hanya dengan alasan/audit.

### QR & Pembayaran

- Token QR acak 256-bit; `token_hash` SHA-256; `token_ciphertext` AES-256-GCM.
- QR tidak memuat PII; resolve wajib sesi + `qr.scan`.
- Invalid/revoked/unknown -> respons seragam.
- Pembayaran verified immutable; reversal OWNER + alasan.
- Idempotency key + lock mencegah duplikasi/overpayment.

### Audit & Logging

- Audit append-only untuk operasi penting: order, status, cancel, payment, reversal, expense, inventory, QC, price, employee, settings, QR, export, AI.
- Field: actor, action, entity, timestamp, old/new teredaksi, IP.
- Log terstruktur dengan `requestId`; tanpa token/password/PII lengkap.
- Audit ditulis dalam transaksi yang sama.

### Backup

- Backup harian/PITR Supabase; backup sebelum migration besar.
- Restore diuji berkala; RPO/RTO didokumentasikan.
- Akses backup dibatasi dan dienkripsi.

## 7. Review Gate

Review `security-engineer` wajib untuk perubahan:

- Auth, RBAC, RLS, permission code.
- Payment, reversal, expense, laporan keuangan.
- QR, upload, export.
- Settings, employee, role.
- AI Assistant.
- Dependency baru dan konfigurasi deployment.

Kriteria lolos: tidak ada temuan critical/high terbuka; medium punya rencana/risiko diterima tertulis; test keamanan lulus.

## 8. Checklist Rilis

- [ ] Endpoint baru memiliki permission server + test negatif.
- [ ] RLS policy diuji untuk anon/operator/admin/owner/nonaktif.
- [ ] Tidak ada secret di bundle/repo/log.
- [ ] Idempotency/rate limit untuk endpoint sensitif.
- [ ] Upload tervalidasi dan bucket private.
- [ ] Audit tersedia untuk operasi penting.
- [ ] Error tidak membocorkan detail internal.
- [ ] Dependency/secret scan bersih.
- [ ] Backup tersedia sebelum migration.

## 9. Insiden

1. Identifikasi dan klasifikasikan severity.
2. Containment (nonaktifkan akses/rotate secret).
3. Investigasi via audit/log.
4. Perbaikan dan test regresi.
5. Komunikasi ke pemilik produk.
6. Postmortem dan update dokumen.

## 10. Referensi

- `.agents/skills/laundryos-security/SKILL.md`
- `.agents/skills/laundryos-auth-rbac/SKILL.md`
- `.agents/skills/laundryos-qr-receipt/SKILL.md`
- `.agents/skills/laundryos-payments-finance/SKILL.md`
- `.agents/skills/laundryos-devops/SKILL.md`

## 11. Review Keamanan Fase 6 (Finalization)

**Status review:** selesai untuk lingkup kode; verifikasi runtime Supabase nyata dan E2E browser belum dapat dijalankan di lingkungan pengembangan ini (lihat `docs/QA_REPORT.md`).

### Kontrol yang ditambahkan/diperkuat

- **RBAC & administrasi:** `create_employee_profile`, `update_employee`, `set_employee_status`, `save_business_settings`, `set_business_logo_path` memerlukan permission OWNER (`employees.manage`/`settings.manage`) dan divalidasi ulang di database. Guard owner aktif terakhir dan larangan menonaktifkan diri sendiri diuji di RPC. Role tidak dapat dibuat dari UI/API.
- **Akun karyawan:** dibuat lewat Supabase Admin API di server (`server-only`) tanpa password default; password hanya ditetapkan karyawan lewat tautan reset. Kompensasi menghapus akun Auth bila insert profil gagal. Tidak ada hard delete; nonaktifkan akun + ban Auth best-effort; `profiles.is_active` tetap penjaga akses utama.
- **Settings:** whitelist key di RPC dan skema Zod `.strict()`, tolak key tak dikenal; perubahan atomik dengan audit old/new; settings bukan tempat secret. Key kebijakan terkunci (timezone, mata uang, stok negatif, pembulatan, AI) tidak dapat diubah lewat `save_business_settings`.
- **Upload logo:** validasi MIME whitelist (`image/png|jpeg|webp`), magic bytes, ukuran maks 1 MB, tolak SVG, nama acak UUID, path tervalidasi regex `logo/<acak>.<ext>`, bucket `business-assets` hanya untuk logo; service role hanya dipakai setelah otorisasi eksplisit.
- **Cron:** `/api/cron/reminders` memerlukan `Authorization: Bearer <CRON_SECRET>` dengan perbandingan timing-safe (hash SHA-256 + `timingSafeEqual`), gagal tertutup bila secret kosong, rate limit, dan RPC cron hanya di-grant ke `service_role`.
- **Header & CSRF:** CSP dengan `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`; HSTS di production; `proxy.ts` menolak mutasi `/api/v1/*` dengan `Origin` lintas host; cookie mengikuti Supabase SSR (`HttpOnly`, `SameSite=Lax`).
- **Rate limit:** pembayaran (create/verify/reject/reverse), resolve QR, upload foto QC, upload logo, ekspor laporan, pembuatan karyawan, reset password, dan cron. Respons `429 RATE_LIMITED` dengan pesan yang dapat ditindaklanjuti.
- **Audit:** `employee.created`, `employee.updated`, `employee.status.change`, `settings.update`, `report.export`, `qc.start` (template), dan operasi Fase 1–5 tetap append-only.

### Temuan & risiko residual

| Tingkat | Temuan | Penanganan |
|---|---|---|
| Medium | Rate limit in-memory hanya per instance server | Diterima untuk single-instance MVP; dicatat untuk pindah ke store bersama (Redis/DB) saat multi-instance |
| Low | Sinkronisasi ban Auth best-effort | Akses tetap ditolak oleh `profiles.is_active` di `getAuthContext`, login, dan RLS; kegagalan ban tidak membuka akses |
| Low | CSP memakai `'unsafe-inline'` untuk script Next.js | Diterima sementara; nonce-based CSP dipertimbangkan pasca-MVP |
| Low | Logo di bucket public read | Hanya berisi logo bisnis yang memang ditampilkan di nota; nama acak dan tervalidasi; bucket `qc-photos` tetap private |
| Info | Bucket `qc-photos`/`business-assets` dibuat manual saat provisioning | Didokumentasikan di `README.md` dan `docs/RUNBOOK.md` |
| Info | Verifikasi runtime Supabase/Docker, E2E browser, uji restore, dan UAT manusia belum dijalankan di lingkungan ini | Wajib diselesaikan sebelum go-live; lihat release gate di `docs/QA_REPORT.md` |

Tidak ada temuan critical/high yang terbuka pada review kode Fase 6.

### Referensi

- `.agents/skills/laundryos-security/SKILL.md`, `laundryos-administration/SKILL.md`, `laundryos-devops/SKILL.md`
- `docs/adr/0006-administrasi-karyawan-settings-dan-hardening-fase-6.md`
- `docs/QA_REPORT.md`
