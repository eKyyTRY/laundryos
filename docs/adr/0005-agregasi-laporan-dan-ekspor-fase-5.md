# ADR-0005 — Agregasi laporan, ekspor PDF/XLSX, dan audit viewer Fase 5

- **Status:** Accepted
- **Tanggal:** 2026-12-23
- **Pemilik:** system-architect
- **Reviewer:** backend-engineer, database-engineer, security-engineer, product-manager

## Context

Fase 5 — Reporting membutuhkan dashboard KPI, chart, laporan operasional/keuangan dengan filter periode, ekspor PDF/XLSX yang konsisten dengan tampilan, serta audit viewer OWNER. Skill `laundryos-dashboard-reports` mewajibkan satu definisi metrik, batas periode `Asia/Jakarta`, angka dashboard = laporan = ekspor, dan pembatasan role di server.

## Decision

1. **Satu set RPC agregasi di database**
   - Helper metrik internal: `private.jakarta_day_start`, `private.assert_report_range`, `private.revenue_between`, `private.cash_received_between`, `private.expenses_between`, `private.receivables_as_of`, `private.inventory_usage_cost_between`.
   - RPC dashboard: `public.get_dashboard_summary(p_date)`, `public.get_dashboard_trend(p_start, p_end)`.
   - RPC laporan: `public.report_revenue`, `report_orders`, `report_payments`, `report_expenses`, `report_inventory`, `report_services`, `report_customers`, `report_employees`, `report_delayed`.
   - Semua batas tanggal dikonversi ke UTC half-open dari `Asia/Jakarta` di database; rentang maksimum 366 hari; `start > end` ditolak `VALIDATION_ERROR`.
   - Definisi metrik mengikuti `docs/ARCHITECTURE.md` §11: revenue, cash received, outstanding receivables (as-of akhir periode), expenses (hanya `ACTIVE`), gross/net profit estimate. Pembayaran `PENDING`/`REJECTED` tidak dihitung cash received.
   - Role filtering di database dan service: operator ditolak laporan; ADMIN hanya laporan operasional dan field finansial dikembalikan `null` tanpa `reports.financial.view`; OWNER penuh.
   - Audit ekspor melalui `public.log_report_export` (permission `reports.export`) yang menulis `audit_logs` action `report.export`.

2. **Service mengubah RPC menjadi `ReportView` ternormalisasi**
   - `getReportView` menghasilkan KPI, tabel, chart, filter, dan periode yang sama untuk UI dan ekspor.
   - `exportReport` memanggil `getReportView` yang sama, lalu membangun file dari `ReportView` tersebut; tidak ada query terpisah untuk ekspor.
   - Rate limit in-memory untuk ekspor (10 permintaan/menit per user) di `src/lib/rate-limit.ts`.

3. **Ekspor tanpa dependency berat/rentan**
   - PDF dibuat server-side dengan `pdfkit` (font standar PDF Helvetica, header bisnis, periode, filter, waktu cetak, nomor halaman).
   - XLSX dibuat dengan penulis OOXML minimal di `src/lib/reports/export.ts` + `fflate` untuk kompresi ZIP. Sel bertipe benar (angka sebagai number, string sebagai `inlineStr`), tanpa formula, sehingga tidak memerlukan `exceljs`/`xlsx` yang menarik dependency rentan.
   - Chart memakai `recharts` (client component) dengan tabel alternatif yang dapat diakses.

4. **Audit viewer**
   - Halaman `/audit` dan endpoint `GET /api/v1/audit-logs` dengan permission `audit.view` (OWNER), filter aksi/entitas/tanggal/pencarian, pagination, dan tampilan `old_values`/`new_values`.

## Consequences

- Dashboard, laporan, dan ekspor memakai RPC dan `ReportView` yang sama sehingga angka konsisten untuk filter yang sama.
- Semua waktu mengikuti `Asia/Jakarta`; order pukul 00:30 WIB masuk hari yang benar.
- `pdfkit`, `fflate`, dan `recharts` ditambahkan sebagai dependency; `serverExternalPackages` mencantumkan `pdfkit` agar file font internalnya tersedia di runtime Next.js.
- Ekspor dibatasi 366 hari dan baris tabel laporan sudah dibatasi di RPC (mis. 50/200 baris) untuk menjaga performa.
- Rate limit in-memory hanya efektif per instance server; untuk deployment multi-instance perlu penyimpanan bersama (dicatat untuk Fase 6).

## Alternatives

- **Menghitung KPI di browser/service dari data mentah:** ditolak karena berisiko angka berbeda antar halaman dan membebani memori.
- **Memakai `exceljs` atau `xlsx`:** ditolak karena `exceljs` menarik `unzipper`/`uuid` dengan advisory high/moderate; penulis OOXML minimal dengan `fflate` cukup untuk tabel laporan dan memiliki 0 advisory.
- **Ekspor memakai query terpisah:** ditolak oleh prinsip konsistensi tampilan = ekspor.
- **Menaruh laporan keuangan di permission operasional:** ditolak; ADMIN tidak boleh melihat omzet/piutang/laba.

## References

- `PRD.md` §15 (reporting), AC-009, AC-011
- `docs/ARCHITECTURE.md` §11
- `docs/DATABASE.md` §4.12
- `docs/API.md` §6.11, §6.12, §8
- Migration `supabase/migrations/20261223000008_phase5_reporting_rpcs.sql`
- `.agents/skills/laundryos-dashboard-reports/SKILL.md`, `laundryos-payments-finance/SKILL.md`
