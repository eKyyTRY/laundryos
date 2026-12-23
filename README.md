<div align="center">

# LaundryOS

**Sistem manajemen operasional laundry modern untuk satu bisnis, satu outlet.**

[![Next.js](https://img.shields.io/badge/Next.js-16.5.3-black?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Vitest](https://img.shields.io/badge/Test-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![Status](https://img.shields.io/badge/status-MVP_selesai-0f766e)](docs/QA_REPORT.md)

</div>

![Dashboard LaundryOS](docs/screenshots/dashboard.png)

## Tentang

LaundryOS adalah aplikasi web untuk mengelola operasional laundry dari pesanan masuk sampai siap diambil: pencatatan pesanan kiloan/satuan dengan harga snapshot, workflow produksi berurutan dengan gate quality control, pembayaran dan piutang, inventaris bahan, laporan operasional dan keuangan, hingga administrasi karyawan.

Aplikasi dibangun sebagai **modular monolith** di atas Next.js App Router dan Supabase (PostgreSQL, Auth, Storage). Seluruh aturan bisnis, otorisasi, dan transaksi atomik dijalankan di server melalui service layer dan RPC PostgreSQL; UI hanya menampilkan data dan memanggil kontrak yang sama.

> [!NOTE]
> Scope MVP: **satu bisnis, satu outlet, pelanggan walk-in**. Tidak ada akun pelanggan, booking online, pickup/delivery, multi-outlet, atau payment gateway otomatis. AI Assistant berstatus opsional pasca-MVP.

## Fitur Utama

| Modul | Kemampuan |
|---|---|
| **Pesanan** | Pesanan kiloan & satuan, harga snapshot, berat aktual, diskon/biaya tambahan, kode order unik, idempotency key, koreksi owner beralasan, pembatalan wajib alasan |
| **Workflow** | `RECEIVED → SORTING → WASHING → DRYING → IRONING → QUALITY_CONTROL → PACKAGING → READY_FOR_PICKUP → COMPLETED` + `CANCELLED`, transisi berurutan, riwayat status lengkap |
| **Quality Control** | Template checklist + item wajib, QC gate sebelum pengemasan/siap diambil, laporan kerusakan/noda, foto bukti di bucket private dengan signed URL |
| **QR & Nota** | Token QR acak di-hash + dienkripsi AES-256-GCM, scan QR (kamera + input manual), rotate/revoke, nota 58mm/80mm siap cetak/PDF |
| **Pembayaran & Keuangan** | Tunai & digital (QRIS/bank transfer), verifikasi/penolakan, reversal append-only, status bayar otomatis, piutang, pengeluaran |
| **Inventaris** | Kategori, supplier, item, transaksi stok append-only, average cost, minimum stock, peringatan stok menipis |
| **Pelaporan** | Dashboard KPI operasional & finansial, tren 30 hari, laporan pesanan/pembayaran/pengeluaran/inventaris/layanan/pelanggan/karyawan/keterlambatan, ekspor PDF & XLSX |
| **Administrasi** | Karyawan & role (tanpa password default, reset password), guard owner aktif terakhir, business settings bertipe, logo bisnis, audit log, notifikasi internal, cron pengingat |
| **Keamanan** | RBAC server-side 37 permission, RLS di seluruh tabel, RPC `SECURITY DEFINER` dengan `search_path = ''`, validasi Zod, audit log append-only, CSP + HSTS, rate limit, origin check mutasi API |

## Tangkapan Layar

| Masuk | Pengaturan |
| --- | --- |
| ![Halaman masuk](docs/screenshots/login.png) | ![Halaman pengaturan](docs/screenshots/settings.png) |

## Tech Stack

| Lapisan | Teknologi |
|---|---|
| Framework | Next.js 16 (App Router, Server Actions, `proxy.ts`), React 19, TypeScript |
| UI | Tailwind CSS 4, komponen shadcn/ui-style, Lucide Icons, Recharts |
| Form & validasi | React Hook Form, Zod |
| Backend & data | Supabase (PostgreSQL, Auth, Storage), RPC transaksional, RLS |
| QR, PDF, XLSX | `qrcode`, `pdfkit`, `fflate` (OOXML) |
| Test & kualitas | Vitest, Testing Library, ESLint, TypeScript strict |

## Arsitektur

```mermaid
flowchart LR
  B[Browser] --> P["proxy.ts<br/>refresh sesi + guard route"]
  P --> A["App Router<br/>Server Components, Server Actions, Route Handlers"]
  A --> F["features/*<br/>UI, form, tabel, chart"]
  A --> S["services/*<br/>aturan bisnis, otorisasi, audit"]
  S --> C["lib/supabase<br/>user client & admin client"]
  C --> DB[("PostgreSQL<br/>tabel + RLS")]
  C --> RPC["RPC transaksional<br/>SECURITY DEFINER"]
  C --> ST[("Storage<br/>qc-photos · business-assets")]
  C --> AU["Supabase Auth"]
```

- **Dependency rule:** `app → features → services → lib/supabase`. UI tidak berisi logika harga, pembayaran, stok, atau workflow.
- **Satu jalur bisnis:** Route Handler, Server Action, dan halaman memanggil service layer yang sama.
- **Atomik:** operasi multi-tabel (pesanan, pembayaran, stok, QC, settings) dieksekusi lewat RPC PostgreSQL dengan lock baris dan audit dalam transaksi yang sama.
- **Konsisten:** waktu disimpan UTC dan ditampilkan `Asia/Jakarta`; uang disimpan sebagai `BIGINT` rupiah bulat.

## Mulai Cepat

**Prasyarat:** Node.js 20.9+ (disarankan 24) dan npm.

### Opsi A — Supabase Hosted (tanpa Docker)

1. Buat proyek di [supabase.com](https://supabase.com), lalu buka **SQL Editor** dan jalankan isi [`supabase/hosted-setup.sql`](supabase/hosted-setup.sql) (sekali saja pada proyek baru). File ini membuat seluruh skema, RPC, RLS, seed, bucket Storage, dan policy foto QC.
2. Pasang dependency dan siapkan environment:

   ```bash
   npm install
   cp .env.example .env.local
   ```

3. Isi `.env.local` dengan **Project URL**, **publishable key**, dan **secret key** dari Supabase Dashboard → Project Settings → API. Buat juga kunci acak:

   ```bash
   openssl rand -hex 32   # QR_TOKEN_ENCRYPTION_KEY
   openssl rand -hex 24   # CRON_SECRET
   ```

4. Buat akun owner pertama:

   ```bash
   node --env-file=.env.local scripts/create-owner.mjs owner@domainanda.id "PasswordKuatAnda" "Nama Owner"
   ```

5. Jalankan aplikasi:

   ```bash
   npm run dev
   ```

   Buka `http://localhost:3000` lalu masuk dengan akun owner tersebut.

### Opsi B — Supabase Lokal (Docker)

```bash
npm install
npm run supabase:start      # salin API URL, anon key, service_role key ke .env.local
npm run supabase:reset      # terapkan migration + seed
node --env-file=.env.local scripts/create-owner.mjs owner@domainanda.id "PasswordKuatAnda" "Nama Owner"
npm run dev
```

Pastikan bucket `qc-photos` (**private**) dan `business-assets` (**public read**) tersedia. Blok SQL bucket + policy ada di bagian akhir `supabase/hosted-setup.sql` dan dapat dijalankan di SQL Editor lokal (`http://127.0.0.1:54323`).

## Environment Variables

| Variabel | Wajib | Keterangan |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | Project URL Supabase (tanpa `/rest/v1/`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya | Publishable/anon key untuk client |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya (server) | Secret/service role key untuk Admin API & operasi terotorisasi; jangan pernah diberi prefix `NEXT_PUBLIC_` |
| `QR_TOKEN_ENCRYPTION_KEY` | Ya (server) | 32 byte (hex 64 karakter atau base64 44 karakter) untuk enkripsi token QR |
| `NEXT_PUBLIC_APP_URL` / `APP_URL` | Disarankan | Origin aplikasi untuk tautan reset password, QR, dan nota |
| `CRON_SECRET` | Ya untuk cron | Header `Authorization: Bearer <secret>` pada `/api/cron/reminders` |
| `NEXT_PUBLIC_APP_ENV` | Tidak | Label environment untuk `/api/health` |

## Script

| Script | Fungsi |
|---|---|
| `npm run dev` | Menjalankan Next.js development server |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan build produksi |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript `--noEmit` |
| `npm test` | Unit test Vitest |
| `npm run supabase:start` / `stop` | Menjalankan / menghentikan Supabase lokal |
| `npm run supabase:reset` | Reset database lokal + migration + seed |
| `npm run supabase:types` | Regenerate `src/types/database.types.ts` dari database lokal |

## Struktur Proyek

```text
.
├── AGENTS.md                    # Kontrak kerja & orkestrasi agent
├── PRD.md                       # Product Requirements Document
├── .agents/
│   ├── agents/                  # 11 definisi agent
│   └── skills/                  # 27 skill modular (SKILL.md)
├── docs/                        # Arsitektur, database, API, desain, keamanan, QA, ADR
│   └── screenshots/             # Tangkapan layar aplikasi
├── scripts/
│   └── create-owner.mjs         # Membuat akun OWNER pertama via Admin API
├── supabase/
│   ├── config.jsonc             # Konfigurasi Supabase CLI lokal
│   ├── migrations/              # 9 migration: schema, helper, RLS, RPC fase 1-6
│   ├── seed.sql                 # Seed lokal/test
│   └── hosted-setup.sql         # Setup satu kali untuk Supabase hosted (+ Storage)
├── src/
│   ├── proxy.ts                 # Refresh sesi + proteksi route + origin check
│   ├── app/                     # (auth), (dashboard), (print), api/v1, api/health, api/cron
│   ├── features/                # auth, dashboard, customers, services, orders, workflow, QC, scan, finance, inventory, reports, employees, settings
│   ├── components/              # ui & shared components
│   ├── services/                # business logic server-only
│   ├── lib/                     # supabase, auth, permissions, validations, utils, reports, uploads, cron-auth
│   └── types/                   # database.types.ts
└── tests/unit/                  # 13 file unit test Vitest (99 test)
```

## Testing & Kualitas

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

- **99 unit test** (13 file) untuk skema validasi, upload logo, rate limit, format, periode laporan, dan komponen kunci.
- **273 pemeriksaan integritas database** via PGlite terhadap seluruh migration, RPC, RLS, guard owner terakhir, dan idempotency.
- Build produksi, lint, typecheck, dan `npm audit --omit=dev` bersih.
- Detail verifikasi dan hal yang belum teruji di lingkungan produksi: [`docs/QA_REPORT.md`](docs/QA_REPORT.md).

## Peran & Hak Akses

| Role | Permission | Fokus |
|---|---|---|
| `OWNER` | 37 | Akses penuh: laporan keuangan, pengaturan, karyawan, audit log, koreksi workflow/pesanan, reversal pembayaran |
| `ADMIN` | 24 | Operasional harian: pesanan, pelanggan, layanan, pembayaran, pengeluaran, QC, laporan operasional |
| `OPERATOR` | 11 | Pesanan, workflow, scan QR, QC, inventaris (lihat), notifikasi |

Otorisasi selalu diverifikasi di server (`requirePermission`) dan diperkuat RLS di database; menyembunyikan menu bukan pengamanan.

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [`PRD.md`](PRD.md) | Scope, aturan bisnis, acceptance criteria |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Batas modul, service layer, keputusan teknis |
| [`docs/DATABASE.md`](docs/DATABASE.md) | Skema, constraint, index, RLS, RPC |
| [`docs/API.md`](docs/API.md) | Kontrak endpoint `/api/v1`, envelope, error |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Threat model, kontrol keamanan, risiko residual |
| [`docs/TESTING.md`](docs/TESTING.md) | Strategi dan matriks test |
| [`docs/RUNBOOK.md`](docs/RUNBOOK.md) | Provisioning, deploy, backup, rollback, insiden |
| [`docs/QA_REPORT.md`](docs/QA_REPORT.md) | Ringkasan verifikasi & release gate |
| [`docs/UAT_CHECKLIST.md`](docs/UAT_CHECKLIST.md) | Checklist UAT per role |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) | Token, komponen, tipografi, motion, copy |
| [`docs/adr/`](docs/adr/README.md) | Architecture Decision Records (ADR-0001 s.d. ADR-0006) |
| [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | Riwayat perubahan |

## Status Implementasi

- **Fase 0 — Agent & dokumentasi:** 11 agent, 27 skill, 15 dokumen di `docs/`.
- **Fase 1 — Foundation:** auth, `proxy.ts`, RBAC + RLS, skema awal, layout dasbor responsif.
- **Fase 2 — Core Management:** pelanggan, layanan, pesanan, harga snapshot, QR, nota, audit.
- **Fase 3 — Laundry Operations:** workflow + QC gate, scan QR, QC + template, notifikasi, pengingat.
- **Fase 4 — Financial Management:** pembayaran, verifikasi, reversal, pengeluaran, inventaris, average cost.
- **Fase 5 — Reporting:** dashboard KPI, laporan, ekspor PDF/XLSX, audit viewer.
- **Fase 6 — Finalization:** administrasi karyawan, business settings + logo, cron, health check, hardening keamanan, dokumentasi rilis.

## Batasan MVP

- Satu bisnis, satu outlet, pelanggan walk-in.
- Tanpa akun pelanggan, booking online, pickup/delivery, multi-outlet, atau payment gateway otomatis.
- AI Assistant opsional pasca-MVP.
- Rate limit disimpan in-memory (cukup untuk satu instance; gunakan penyimpanan bersama untuk multi-instance).
- Tidak ada akun atau password default di seed; owner pertama dibuat lewat `scripts/create-owner.mjs` atau Dashboard Supabase.
