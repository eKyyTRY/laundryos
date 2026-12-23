---
name: laundryos-devops
description: Standar DevOps LaundryOS untuk environment, secrets, CI/CD, deployment migration Supabase, backup/restore, observability, cron, dan rollback.
---

# LaundryOS DevOps

## Skill Name

`laundryos-devops`

## Description

Skill ini mengatur operasi pengembangan dan produksi LaundryOS: environment, environment variables, pipeline CI/CD, deployment aplikasi dan migration database, backup, monitoring, cron, serta rollback.

## Purpose

Memastikan aplikasi dapat dirilis dengan aman, konsisten, dapat dipulihkan, dan terpantau tanpa mengekspos rahasia.

## Project Context

Rekomendasi platform: Vercel/Next.js hosting + Supabase (Postgres/Auth/Storage). Bisa dihosting di platform lain selama kompatibel Next.js dan Supabase. Single business/single outlet, tetapi environment tetap dipisah local/preview/staging/production.

## Scope and Responsibilities

Mencakup:

- Environment dan konfigurasi.
- Secrets management.
- CI: lint, typecheck, test, build, E2E.
- CD: preview/production, migration.
- Backup/restore, monitoring, alert, cron.
- Runbook insiden/rollback.

Tidak mencakup arsitektur aplikasi atau aturan bisnis.

## Core Principles

1. **Environment parity** — local/test/prod memakai mekanisme sama, data berbeda.
2. **Secrets never in git** — hanya environment/secret manager.
3. **Migrations forward-only** — tidak edit migration yang sudah diterapkan; rollback via forward-fix atau backup.
4. **Test before deploy** — pipeline hijau dan release gate.
5. **Least privilege** — akses production minimal, service role terbatas.
6. **Backup tested** — backup belum sah sebelum restore diuji.
7. **Observable** — log, error tracking, uptime, backup alert.
8. **Rollback ready** — setiap rilis punya rencana rollback.

## Technical Standards

### Environment Variables

| Variable | Scope | Catatan |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client/server | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client/server | anon key, dilindungi RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | jangan `NEXT_PUBLIC_*`, hanya admin operation |
| `SUPABASE_DB_URL` / migration credentials | CI/server | untuk Supabase CLI/migration |
| `QR_TOKEN_ENCRYPTION_KEY` | server only | 32 byte base64/hex; rotasi terdokumentasi |
| `APP_URL` | server | URL publik untuk QR/receipt/reset |
| `CRON_SECRET` | server | header cron job |
| `AI_PROVIDER_API_KEY` | server only | opsional pasca-MVP |
| `NEXT_PUBLIC_APP_ENV` | client | label environment, bukan rahasia |

- `.env.example` hanya berisi nama dan placeholder, tanpa nilai nyata.
- `.env*` masuk `.gitignore` kecuali `.env.example`.
- Secret production hanya di dashboard platform/secret manager; akses dicatat.
- Rotasi: buat kunci baru, deploy, re-enkripsi token QR/reissue bila perlu, cabut kunci lama.

### CI Pipeline

Urutan minimal:

1. Install dependency (lockfile, cache).
2. Lint + format check.
3. Typecheck (`tsc --noEmit`).
4. Unit + component test.
5. Build Next.js.
6. Integration test dengan Supabase lokal (jika tersedia di CI).
7. E2E Playwright terhadap preview/local (smoke + alur kritis).
8. Secret/dependency scan (Dependabot/CodeQL/Trivy sesuai platform).
9. Upload artifact coverage/laporan.

- Pipeline wajib deterministik dan tidak mengakses production.
- Branch protection: merge hanya jika check wajib hijau.
- Migration dicek di CI terhadap database kosong/versi sebelumnya.

### Deployment

- Preview untuk setiap PR; staging untuk UAT; production hanya dari main/tag dengan approval.
- Urutan rilis: backup -> migration (expand) -> deploy app -> smoke test -> verifikasi -> contract migration berikutnya.
- Migration berat dijalankan di luar jam sibuk; migration destruktif butuh backup + approval.
- Smoke test production: health check, login owner (akun uji aman), buka dashboard, buat/cek data uji terkontrol atau read-only check.
- Rollback aplikasi: deploy versi sebelumnya. Rollback database: forward-fix atau restore backup sesuai runbook; jangan mengandalkan down migration yang belum diuji.

### Cron & Background Jobs

- Job: notifikasi due soon/overdue/unpaid, low stock (jika tidak event-driven), backup verification.
- Route cron dilindungi `CRON_SECRET` (header `Authorization: Bearer ...` atau mekanisme platform) dan rate limit.
- Job harus idempotent dan mencatat hasil (jumlah notifikasi, error).
- Monitoring kegagalan cron.

### Backup & Recovery

- Supabase: aktifkan backup harian/PITR sesuai paket; backup sebelum migration besar.
- Simpan konfigurasi Storage (bucket policy) dan secrets di secret manager (bukan di repo).
- Uji restore minimal sebelum go-live dan berkala; catat RTO/RPO aktual.
- Target awal: RPO <= 24 jam (idealnya PITR), RTO <= 4 jam; sesuaikan dengan paket.
- Runbook restore: hentikan traffic/mutasi, restore, verifikasi integritas, smoke test, buka traffic.

### Observability

- Log terstruktur server-side (JSON) dengan requestId; jangan log PII/secret.
- Error tracking (Sentry atau platform) dengan source map, redaksi PII.
- Uptime check untuk halaman login/dashboard.
- Alert: error rate, 5xx, cron gagal, backup gagal, storage penuh, biaya AI (jika ada).
- Dashboard metrik: latency, error, DB slow query.

## Implementation Guidelines

- Gunakan Supabase CLI untuk migration lokal/CI: `supabase db reset`, `supabase migration up`, `supabase db push` sesuai alur.
- Jangan menjalankan `db reset` di production.
- Gunakan service role hanya di job/server; rotasi berkala.
- Konfigurasi security headers di `next.config`/middleware.
- Health endpoint `/api/health` (tanpa detail sensitif) untuk uptime.
- Dokumentasikan semua environment variable di README/runbook.
- Rilis menggunakan changelog dan release note.

## Business Rules

- Tidak ada downtime yang direncanakan tanpa komunikasi ke owner.
- Backup wajib sebelum perubahan schema destruktif.
- Data production tidak boleh disalin ke local/test tanpa anonimisasi dan persetujuan.
- Cron notifikasi tidak boleh mengirim notifikasi ganda.
- Deployment production harus melalui release gate QA + arsitektur + keamanan.

## Security Considerations

- Secret scanning di CI; blokir commit berisi key.
- Dependency lock dan update keamanan terjadwal.
- Akses production minimum; MFA pada platform/Supabase/GitHub.
- Log tidak memuat token, password, service key, PII.
- Rate limit cron dan endpoint publik.
- CSP/HSTS di production; cookie aman.
- Audit akses admin platform.

## Performance Considerations

- Gunakan cache build dan CDN untuk aset statis.
- Pilih region hosting dekat pengguna/Supabase (Asia/Jakarta/Singapore) untuk latensi.
- Monitoring cold start/serverless duration.
- Batasi ukuran bundle dan gunakan image optimization.
- Backup/export berat dijalankan async di luar request user.

## Accessibility Considerations

Tidak berlaku langsung. Pastikan halaman error/maintenance tetap dapat diakses dan mengumumkan status dengan jelas.

## Anti-Patterns

- Secret di repository, log build, atau `NEXT_PUBLIC_*`.
- Menjalankan migration manual tanpa catatan di production.
- `supabase db reset` di production.
- Deploy tanpa backup/test.
- Cron tanpa autentikasi.
- Backup yang belum pernah diuji restore.
- Log berisi PII/token.
- Satu environment untuk semua tahap.

## Required Workflow

1. Siapkan environment + secrets + `.env.example`.
2. Susun pipeline CI dan branch protection.
3. Siapkan migration deployment + backup.
4. Konfigurasi monitoring/alert/cron.
5. Uji restore dan rollback di staging.
6. Dokumentasikan runbook dan release.

## Testing Requirements

- CI pipeline berjalan dari commit bersih.
- Migration dari nol dan dari versi sebelumnya.
- Smoke test preview/staging.
- Uji cron dengan secret valid/invalid dan idempotensi.
- Uji restore backup di lingkungan terpisah.
- Uji rollback aplikasi.
- Secret scan dan dependency scan.

## Acceptance Criteria

- Pipeline hijau dan wajib sebelum merge.
- Environment terpisah dan terdokumentasi.
- Secret tidak bocor.
- Backup terverifikasi dan restore diuji.
- Monitoring/alert dasar aktif.
- Rollback runbook tersedia dan diuji.
- Cron aman dan idempotent.

## Deliverables

- Konfigurasi CI/CD, `.env.example`, runbook, backup evidence, monitoring.
- Update `docs/DEVELOPMENT_ROADMAP.md`/`docs/SECURITY.md` bila perlu.

## Definition of Done

- Pipeline dan deployment terbukti.
- Restore/rollback diuji.
- Tidak ada secret di repo.
- Runbook lengkap.
- Review `security-engineer` dan `system-architect` selesai.

## Related Skills

`laundryos-security`, `laundryos-performance`, `laundryos-testing`, `laundryos-database`, `laundryos-documentation`.
