# Runbook Operasional LaundryOS

**Status:** Approved  
**Authority:** `devops-engineer` + `system-architect`  
**Sumber terkait:** `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `.agents/skills/laundryos-devops/SKILL.md`

## 1. Environment Variables

| Variable | Scope | Wajib | Catatan |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client/server | Ya | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client/server | Ya | Anon key, dilindungi RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Ya | Admin API/Storage terotorisasi; jangan `NEXT_PUBLIC_*` |
| `QR_TOKEN_ENCRYPTION_KEY` | server only | Ya | 32 byte base64/hex untuk enkripsi token QR |
| `NEXT_PUBLIC_APP_URL` / `APP_URL` | server | Ya | Origin aplikasi untuk tautan reset password/QR |
| `CRON_SECRET` | server only | Ya untuk cron | Header `Authorization: Bearer <secret>` |
| `NEXT_PUBLIC_APP_ENV` | client | Disarankan | Label environment (`production`/`staging`/`development`) |

Secret production hanya disimpan di secret manager/platform; jangan commit `.env*` selain `.env.example`. Rotasi `QR_TOKEN_ENCRYPTION_KEY` membutuhkan re-enkripsi/reissue token QR.

## 2. Provisioning Supabase

1. Jalankan migration berurutan `supabase/migrations/*.sql` (atau `supabase db push` di project remote setelah backup).
2. Jalankan `supabase/seed.sql` hanya untuk local/staging; **jangan** seed akun dengan password default.
3. Buat bucket Storage:
   - `qc-photos` — **private** (foto QC, signed URL 300 detik).
   - `business-assets` — **public read** untuk logo bisnis (`logo/<uuid>.<ext>`).
4. Buat akun owner pertama melalui Supabase Studio/Admin API dengan password kuat pilihan owner, lalu buat profil:

   ```sql
   insert into public.profiles (id, email, full_name, role_id)
   select u.id, lower(u.email), 'Nama Owner', r.id
   from auth.users u
   cross join public.roles r
   where lower(u.email) = lower('owner@domainanda.id')
     and r.name = 'OWNER';
   ```

5. Verifikasi `select count(*) from public.profiles where is_active;` minimal 1 OWNER.

## 3. Urutan Deploy

1. Pastikan CI hijau: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm audit --omit=dev`.
2. Backup database production (lihat §5) sebelum migration.
3. Terapkan migration (expand) — jangan edit migration yang sudah diterapkan; perubahan lanjutan lewat migration baru.
4. Deploy aplikasi versi baru (preview → staging UAT → production dengan approval).
5. Smoke test:
   - `GET /api/health` mengembalikan `status: "ok"`.
   - Login owner, buka `/dashboard`, `/orders`, `/reports`, `/employees`, `/settings`.
   - Pastikan data uji terkontrol/read-only; jangan buat data dummy di production.
6. Aktifkan/monitor cron: panggil `/api/cron/reminders` dengan secret dari scheduler (mis. Vercel Cron setiap 15–60 menit). Pastikan respons sukses dan log `cron.reminders` tercatat.

## 4. Rollback

- **Aplikasi:** deploy ulang build/versi sebelumnya melalui platform; tidak ada perubahan schema yang di-rollback otomatis.
- **Database:** gunakan forward-fix atau restore backup sesuai §5. Jangan bergantung pada down migration yang belum diuji. Migration bersifat aditif; aplikasi versi lama tetap dapat membaca kolom/tabel baru.
- Setelah rollback: jalankan smoke test, cek log error, dan catat insiden di changelog/postmortem.

## 5. Backup & Restore

- Aktifkan backup harian/PITR Supabase sesuai paket; target awal RPO ≤ 24 jam (idealnya PITR), RTO ≤ 4 jam.
- Backup wajib sebelum migration besar/destruktif; simpan konfigurasi bucket dan secrets di secret manager.
- **Uji restore** di project terpisah:
  1. Hentikan traffic/mutasi (mode maintenance atau blokir akses).
  2. Restore backup ke project target.
  3. Verifikasi integritas: jumlah order, total pembayaran verified, saldo stok, audit log, RLS aktif, bucket Storage.
  4. Jalankan smoke test aplikasi terhadap database hasil restore.
  5. Buka traffic kembali; catat waktu restore aktual (RTO) dan titik backup (RPO).
- Bukti restore (tanggal, target, hasil) wajib dicatat sebelum go-live.

## 6. Monitoring & Alert

- Uptime check `GET /api/health` dan halaman `/login`.
- Error tracking (Sentry/platform) dengan redaksi PII/secret; log server terstruktur JSON tanpa token/password/PII.
- Alert: error rate/5xx, kegagalan cron (tidak ada log sukses dalam jendela yang diharapkan), kegagalan backup, storage penuh, lonjakan `429`.
- Metrik: latency, error rate, query lambat, jumlah notifikasi pengingat per run.

## 7. Insiden

1. Identifikasi & klasifikasi severity.
2. Containment: nonaktifkan akun terkait (`/employees`), rotasi secret (`SUPABASE_SERVICE_ROLE_KEY`, `QR_TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`), atau hentikan traffic.
3. Investigasi via audit log (`/audit`) dan log aplikasi.
4. Perbaikan + test regresi + migration forward-fix bila perlu.
5. Komunikasi ke owner produk; postmortem dan pembaruan dokumen/changelog.

## 8. Catatan Keterbatasan Saat Ini

- Rate limit bersifat in-memory per instance; multi-instance membutuhkan store bersama.
- Bucket Storage dan cron scheduler harus dikonfigurasi di platform (tidak dibuat oleh migration SQL).
- Verifikasi restore, UAT, dan E2E browser belum dijalankan di lingkungan pengembangan ini; lihat `docs/QA_REPORT.md`.
