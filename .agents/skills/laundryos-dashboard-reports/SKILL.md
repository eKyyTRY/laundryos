---
name: laundryos-dashboard-reports
description: Standar dashboard dan laporan LaundryOS untuk KPI real-time, chart, filter periode Asia/Jakarta, laporan operasional/keuangan, serta ekspor PDF/XLSX yang konsisten.
---

# LaundryOS Dashboard & Reports

## Skill Name

`laundryos-dashboard-reports`

## Description

Skill ini mengatur perhitungan KPI dashboard, chart, widget, laporan operasional dan keuangan, filter tanggal/status/layanan/karyawan, serta ekspor PDF/XLSX yang isinya identik dengan tampilan.

## Purpose

Memberikan pemilik dan admin informasi bisnis yang akurat, konsisten, real-time, dan dapat dipertanggungjawabkan tanpa angka yang saling bertentangan.

## Project Context

Dashboard dan laporan membaca database aktual, bukan data dummy. Semua waktu disimpan UTC dan ditampilkan `Asia/Jakarta`. Revenue, cash received, receivables, expenses, dan profit adalah metrik terpisah (lihat `laundryos-payments-finance`). OWNER melihat penuh; ADMIN terbatas operasional; OPERATOR tanpa data finansial.

## Scope and Responsibilities

Mencakup:

- KPI dashboard dan definisi perhitungan.
- Chart pendapatan, jumlah pesanan, performa layanan, pengeluaran.
- Widget pesanan terbaru, due soon, aktivitas karyawan, stok rendah, belum lunas.
- Laporan: daily/monthly orders, revenue, payments, expenses, inventory, service performance, customer performance, employee productivity, delayed orders.
- Filter dan ekspor PDF/XLSX.
- Konsistensi angka antara dashboard, laporan, dan ekspor.

Tidak mencakup pencatatan transaksi sumber.

## Core Principles

1. **Database aktual** — tidak ada angka hardcode/dummy.
2. **Definisi tunggal** — satu fungsi/RPC agregasi dipakai dashboard, laporan, dan ekspor.
3. **Timezone-aware** — batas hari/bulan `Asia/Jakarta` dikonversi ke UTC half-open.
4. **Role-aware** — query/filter data mengikuti permission; operator tanpa finansial.
5. **Consistency** — angka di layar = angka di ekspor untuk filter yang sama.
6. **No false precision** — profit adalah estimasi; beri label yang jelas.
7. **Performance** — agregasi di database, bukan di browser.

## Technical Standards

### Periode

- Input tanggal `YYYY-MM-DD` ditafsirkan `Asia/Jakarta`; query memakai `[start 00:00 WIB -> UTC, end+1day 00:00 WIB -> UTC)`.
- Default dashboard: hari ini (Asia/Jakarta). Chart default 30 hari terakhir; laporan default bulan berjalan.
- `start_date > end_date` -> `400`; rentang maksimum ekspor dibatasi (mis. 366 hari) dan didokumentasikan.

### KPI Dashboard

| KPI | Definisi |
|---|---|
| Total pesanan hari ini | Jumlah order dengan `order_date` hari ini (semua status). |
| Pesanan baru | Order hari ini berstatus `RECEIVED`. |
| Pesanan sedang diproses | Order aktif status `SORTING` s/d `PACKAGING`. |
| Pesanan siap diambil | Order status `READY_FOR_PICKUP`. |
| Pesanan terlambat | `due_date < now()` dan status bukan `COMPLETED`/`CANCELLED`. |
| Omzet hari ini | Revenue hari ini: `SUM(total_amount)` order non-cancelled dengan `order_date` hari ini. |
| Pembayaran diterima | Cash received hari ini: verified payments `received_at` hari ini - reversal `processed_at` hari ini. |
| Piutang pesanan | Outstanding receivables per saat ini (semua order non-cancelled). |
| Pengeluaran hari ini | Expenses `ACTIVE` dengan `expense_date` hari ini. |
| Estimasi laba | `Omzet hari ini - Pengeluaran hari ini` (net profit estimate harian). |

- KPI finansial (`omzet`, `pembayaran diterima`, `piutang`, `pengeluaran`, `estimasi laba`) hanya untuk `dashboard.financial.view` (OWNER). ADMIN dan OPERATOR hanya menerima KPI operasional; ADMIN tetap dapat mengelola pembayaran melalui modul Pembayaran. Chart pendapatan dan pengeluaran juga OWNER-only.
- `Estimasi laba` diberi label "Estimasi" dan tooltip definisi.

### Chart

- Revenue chart: revenue per hari/bulan dari order non-cancelled; pisahkan cash received bila diperlukan.
- Order chart: jumlah order per hari/bulan, opsional stacked status.
- Service performance: jumlah item/quantity dan revenue per layanan (snapshot `service_name_snapshot`), top N.
- Expense chart: total per kategori per periode.
- Chart kosong menampilkan empty state, bukan chart nol palsu.

### Widget

- Recent orders: 5–10 order terbaru, field sesuai role.
- Due soon: order aktif dengan `due_date` dalam `notifications.due_soon_hours` (default 24 jam).
- Employee activity: hitungan transisi/QC/pembayaran per karyawan (sesuai izin).
- Low stock: item aktif `current_stock <= minimum_stock`.
- Unpaid: order non-cancelled dengan `payment_status IN ('UNPAID','PARTIAL')`, urut due date.

### Laporan

- Orders: daily/monthly, filter status, payment, layanan, karyawan, tanggal.
- Revenue: periode, total revenue, breakdown harian/bulanan/layanan.
- Payments: daftar/agregat verified, pending, rejected, reversal; cash received.
- Expenses: kategori, tanggal, total; exclude cancelled.
- Inventory: stok saat ini, pergerakan, low stock, nilai persediaan (`current_stock * average_purchase_price`).
- Service performance: jumlah order/item, quantity, revenue per layanan.
- Customer performance: jumlah order, total belanja (net paid/revenue), frekuensi, terakhir order.
- Employee productivity: jumlah transisi status, QC, pembayaran yang diproses per karyawan.
- Delayed orders: order overdue beserta lama keterlambatan.
- Export: PDF (ringkasan + tabel) dan XLSX (data tabular); nama file memuat jenis laporan + periode.

### Ekspor

- Ekspor memakai service/query yang sama dengan tampilan, dengan filter yang sama.
- PDF dibuat server-side, font di-embed, header bisnis, periode, filter aktif, waktu cetak, nomor halaman.
- XLSX memakai kolom bertipe benar (angka sebagai number, tanggal sebagai date/string konsisten), tanpa formula yang dapat rusak.
- Audit `report.export` (user, jenis, filter, waktu); rate limit.
- Jangan menyertakan data yang tidak boleh dilihat role; admin tidak boleh mengekspor laporan finansial owner.

## Implementation Guidelines

- Buat RPC/view agregasi: `dashboard_summary`, `report_revenue`, `report_orders`, `report_payments`, `report_expenses`, `report_services`, `report_customers`, `report_employees`, `report_delayed`.
- Satu RPC mengembalikan KPI dan metadata periode dalam satu snapshot transaksi.
- Dashboard Server Component memanggil service; chart client menerima data yang sudah teragregasi.
- Revalidasi dashboard setelah mutasi order/payment/expense/inventory; jangan cache lintas user.
- Format angka di UI: `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })`; tanggal `Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta' })`.
- Gunakan `tabular-nums` untuk angka.
- Ekspor besar: batasi rentang/baris atau streaming; jangan memuat semua data ke memori browser.

## Business Rules

- FR-002, FR-013, AC-009, AC-011.
- Revenue, cash received, receivables, expenses terpisah.
- Unverified digital payments tidak dihitung sebagai cash received.
- Order cancelled tidak dihitung revenue; expenses cancelled tidak dihitung expense.
- Laporan harus mengikuti filter periode yang dipilih.
- Ekspor harus sama dengan data tampilan.

## Security Considerations

- Cek permission per laporan: `reports.operational.view` (OWNER/ADMIN), `reports.financial.view` (OWNER), `reports.export`.
- Operator tidak boleh mengakses endpoint laporan; server mengembalikan 403.
- Jangan menerima `role`/`filter` SQL mentah; whitelist parameter.
- Ekspor berisi PII: kirim sebagai attachment, jangan simpan di bucket public, audit, rate limit.
- Jangan log isi laporan.

## Performance Considerations

- Index pendukung: `orders(order_date desc)`, `orders(order_status, due_date)`, `payments(received_at)`, `expenses(expense_date)`, `order_items(service_id)`.
- Agregasi di DB; hindari N+1 dan memuat seluruh order ke memori.
- Chart data dibatasi titik (mis. maks 90 hari atau agregasi bulanan untuk rentang panjang).
- Lazy-load Recharts; skeleton per kartu.
- Pertimbangkan materialized view hanya jika data besar dan stale tolerance jelas; default query agregat terindex.

## Accessibility Considerations

- Chart memiliki ringkasan teks/tabel alternatif; jangan hanya mengandalkan warna seri.
- KPI memiliki label dan satuan jelas; perubahan angka tidak mengganggu screen reader.
- Tabel laporan dapat di-scroll keyboard, header sticky, dan tombol ekspor berlabel.
- Empty state menjelaskan mengapa data kosong dan tindakan berikutnya.

## Anti-Patterns

- Menghitung KPI di browser dari data mentah yang di-fetch semua.
- Angka dashboard berbeda dari laporan karena query berbeda.
- Mencampur revenue dan cash received.
- Menganggap pending payment sebagai pendapatan.
- Filter tanggal memakai timezone server/UTC tanpa konversi.
- Ekspor memakai query terpisah yang tidak identik.
- Menampilkan data finansial ke operator.
- Chart dengan data dummy saat kosong.

## Required Workflow

1. Tetapkan definisi KPI/laporan dan filter.
2. Implementasi RPC/view agregasi + test angka.
3. Implementasi service + endpoint + halaman.
4. Implementasi ekspor dengan query yang sama.
5. Test AC-009/AC-011, role, timezone, konsistensi ekspor.
6. Update dokumentasi metrik dan API.

## Testing Requirements

- Unit: batas periode Asia/Jakarta (00:00 WIB), revenue vs cash, receivables as-of, expenses cancelled.
- Integration: dataset kecil dengan angka eksplisit; verifikasi setiap KPI.
- Integration: filter tanggal/status/layanan/karyawan.
- Consistency: ekspor XLSX/PDF sama dengan data tampilan.
- Authorization: operator 403, admin tidak bisa laporan finansial owner.
- Timezone: order 23:30 WIB masuk hari yang benar.
- Chart/empty state tidak error.

## Acceptance Criteria

- AC-009 dan AC-011 terpenuhi.
- Semua KPI sesuai definisi dan real-time dari DB.
- Angka dashboard = laporan = ekspor untuk filter sama.
- Unverified payment tidak masuk cash received.
- Role filtering bekerja di server.
- Export PDF/XLSX dapat dibuka dan akurat.

## Deliverables

- RPC/view agregasi, service, endpoint, halaman dashboard/laporan.
- Export PDF/XLSX.
- Test dan definisi metrik terdokumentasi.

## Definition of Done

- Test angka, role, timezone, dan ekspor lulus.
- Review `security-engineer` untuk ekspor selesai.
- Performa dashboard terukur.
- Dokumen dan changelog diperbarui.

## Related Skills

`laundryos-payments-finance`, `laundryos-order-pricing`, `laundryos-workflow`, `laundryos-inventory`, `laundryos-performance`, `laundryos-frontend-architecture`.
