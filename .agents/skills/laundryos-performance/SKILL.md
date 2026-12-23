---
name: laundryos-performance
description: Standar performa LaundryOS untuk query/index, server rendering, bundle, font, gambar, caching, chart, realtime, dashboard, dan budget Web Vitals.
---

# LaundryOS Performance

## Skill Name

`laundryos-performance`

## Description

Skill ini menetapkan cara mengukur dan mengoptimalkan performa LaundryOS di database, server, dan browser tanpa mengorbankan akurasi data atau keamanan.

## Purpose

Menjaga aplikasi tetap responsif untuk operasional harian, dashboard cepat, dan halaman mobile tetap ringan.

## Project Context

Next.js App Router + Supabase/PostgreSQL. Halaman padat tabel/form/chart. Pengguna mobile di outlet. Data keuangan harus akurat; caching tidak boleh menampilkan angka basi lintas user.

## Scope and Responsibilities

Mencakup:

- Budget performa dan pengukuran.
- Optimasi query/index dan agregasi.
- Server/client rendering, bundle, lazy loading.
- Font, gambar, caching, realtime.
- Dashboard, laporan, export, scanner.

Tidak mencakup desain visual atau aturan bisnis.

## Core Principles

1. **Measure first** — profil sebelum optimasi.
2. **Database does aggregation** — jangan pindahkan pekerjaan berat ke browser.
3. **Server-first, minimal JS** — Client Component seperlunya.
4. **Pagination everywhere** — tidak ada list tanpa batas.
5. **No stale financial data** — caching hanya untuk data aman/statis.
6. **Budget-driven** — target terukur, bukan "terasa cepat".
7. **Proportional** — jangan optimasi prematur yang menambah kompleksitas.

## Technical Standards

### Budget

| Area | Target |
|---|---|
| LCP (mobile, halaman utama) | < 2.5s (p75) |
| INP | < 200ms (p75) |
| CLS | < 0.1 (p75) |
| API list/detail p95 | < 500ms |
| Dashboard summary p95 | < 800ms |
| Export 1 bulan | < 10s (async/streaming bila lebih) |
| JS awal halaman dashboard | <= 180KB gzip (target; ukur dan dokumentasikan) |

- Ukur dengan Lighthouse/Web Vitals untuk frontend, `EXPLAIN (ANALYZE, BUFFERS)` untuk query, dan timing test untuk service.

### Database

- Index sesuai `laundryos-database`; verifikasi dengan `EXPLAIN`.
- Hindari N+1: gunakan join/aggregate/RPC, bukan query per baris.
- List memakai keyset/offset pagination yang terindex; `count` hanya bila perlu.
- Dashboard/laporan memakai RPC/view agregat dengan filter tanggal terindex.
- Pilih kolom spesifik; jangan `select('*')` pada tabel besar.
- Gunakan transaksi pendek; jangan menahan lock saat operasi berat.
- Batasi rentang laporan/export; gunakan streaming untuk data besar.

### Next.js / Frontend

- Server Component default; `'use client'` hanya untuk interaksi.
- Lazy-load Recharts, QR scanner, PDF preview, dialog berat.
- Gunakan `next/font` (self-host), `next/image`, dan ukuran gambar responsif.
- Hindari library berat untuk format tanggal/uang; gunakan `Intl`/util ringan.
- Bundle analyzer di CI; periksa import ikon per ikon dari Lucide.
- Skeleton dengan ukuran tetap; chart/tabel reserve ruang.
- Jangan fetch API internal dari Server Component.
- `Promise.all` untuk query independen; hindari waterfall.
- Streaming/Suspense untuk bagian dashboard yang lambat.

### Caching & Realtime

- Aset statis: cache immutable.
- Data publik (logo): cache CDN.
- Data terautentikasi/finansial: jangan cache lintas user; revalidasi setelah mutasi.
- Supabase Realtime opsional untuk notifikasi/antrean; jangan untuk total pembayaran/stok sebagai sumber kebenaran.
- Jika realtime dipakai, batasi channel per user/permission dan unsubscribe saat unmount.

## Implementation Guidelines

- Tambahkan timing log untuk service/RPC lambat (> 500ms) dengan requestId.
- Dashboard: satu RPC `dashboard_summary` + query widget paralel; jangan 10 query terpisah.
- Tabel: server-side pagination/sort/filter; debounce search 300ms.
- Export: batasi periode; gunakan worker/streaming; jangan blokir request utama.
- Upload foto QC: kompres di client sebelum upload (jika aman) dan batasi ukuran.
- Realtime: hanya bila kebutuhan UX jelas; fallback polling/refresh manual.
- Review performa wajib untuk halaman dashboard, orders, reports, dan scan.

## Business Rules

- Angka finansial harus real-time setelah mutasi; jangan tampilkan cache basi.
- Export harus memakai data terbaru sesuai filter.
- Unverified payment tidak boleh muncul sebagai cash received karena cache.
- Perubahan stok setelah transaksi harus langsung terlihat di halaman inventory.

## Security Considerations

- Jangan cache response terautentikasi di CDN publik.
- Jangan menaruh data sensitif di client storage.
- Rate limit melindungi endpoint berat (export, AI, scan).
- Profiling/log tidak boleh memuat token/PII.

## Performance Considerations

Ini adalah inti skill; terapkan seluruh budget dan teknik di atas.

## Accessibility Considerations

Performa buruk adalah hambatan aksesibilitas. Pastikan loading state diumumkan, tidak ada layout shift yang menggeser fokus, dan halaman tetap dapat digunakan di koneksi lambat (skeleton, progressive loading).

## Anti-Patterns

- `select('*')` dan memuat semua data.
- N+1 query di loop.
- Menghitung agregat di browser dari ribuan row.
- Cache data finansial lintas user.
- Import seluruh library chart/ikon di setiap halaman.
- Font dari CDN eksternal.
- Chart tanpa lazy load.
- Optimasi tanpa pengukuran.
- Realtime untuk menggantikan transaksi server.

## Required Workflow

1. Ukur baseline (Lighthouse, Web Vitals, EXPLAIN, timing).
2. Identifikasi bottleneck nyata.
3. Terapkan perubahan terlokalisasi.
4. Ukur ulang dan bandingkan.
5. Tambahkan regression guard (budget test/log).
6. Dokumentasikan hasil.

## Testing Requirements

- Lighthouse/Web Vitals untuk dashboard, orders, reports, scan.
- `EXPLAIN` untuk query dashboard/laporan/list.
- Load test ringan untuk endpoint list/dashboard/export.
- Test N+1 dengan query log.
- Test caching tidak menampilkan data basi setelah mutasi.
- Bundle size check di CI.
- Test mobile throttling.

## Acceptance Criteria

- Budget Web Vitals terpenuhi atau penyimpangan terdokumentasi.
- Tidak ada N+1/`select('*')` pada jalur kritis.
- Dashboard/laporan memakai agregasi DB.
- Data finansial selalu segar setelah mutasi.
- Bundle dan lazy loading sesuai target.
- Review `system-architect` selesai.

## Deliverables

- Hasil pengukuran sebelum/sesudah.
- Optimasi query/kode.
- Budget check di CI.
- Update dokumen performa.

## Definition of Done

- Baseline dan hasil akhir terdokumentasi.
- Tidak ada regresi fungsional.
- Budget terpenuhi atau ada rencana perbaikan.
- Review QA/arsitektur selesai.

## Related Skills

`laundryos-database`, `laundryos-frontend-architecture`, `laundryos-dashboard-reports`, `laundryos-testing`, `laundryos-devops`.
