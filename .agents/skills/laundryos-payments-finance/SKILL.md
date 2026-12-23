---
name: laundryos-payments-finance
description: Aturan pembayaran dan keuangan LaundryOS untuk CASH/QRIS/BANK_TRANSFER, verifikasi, reversal, status bayar, piutang, pengeluaran, dan metrik laporan keuangan.
---

# LaundryOS Payments & Finance

## Skill Name

`laundryos-payments-finance`

## Description

Skill ini mengatur pencatatan pembayaran pesanan, verifikasi pembayaran digital, reversal/refund, perhitungan status pembayaran, pengeluaran, serta definisi metrik keuangan (revenue, cash received, receivables, expenses, gross/net profit estimate).

## Purpose

Memastikan uang tercatat akurat, tidak ada duplikasi, pembayaran terverifikasi tidak dapat dimanipulasi, dan laporan keuangan memiliki definisi yang konsisten.

## Project Context

Metode: `CASH`, `QRIS`, `BANK_TRANSFER`. Pembayaran digital diverifikasi manual oleh ADMIN/OWNER. Tidak ada payment gateway otomatis. MVP bukan double-entry accounting. Semua nominal integer rupiah.

## Scope and Responsibilities

Mencakup:

- Create payment, verify/reject digital, reverse/refund.
- Perhitungan `orders.payment_status`.
- Idempotency dan anti-overpayment.
- Expense create/update/cancel.
- Definisi metrik laporan keuangan.
- Audit dan notifikasi pembayaran.

Tidak mencakup tampilan chart (`laundryos-dashboard-reports`) atau stok (`laundryos-inventory`).

## Core Principles

1. **Only verified payments count** — `PENDING`/`REJECTED` tidak dihitung sebagai uang masuk.
2. **No edit/delete verified payment** — koreksi hanya reversal beralasan.
3. **No overpayment** — total pembayaran sah tidak boleh melebihi tagihan.
4. **Idempotent writes** — retry/double-click tidak membuat transaksi ganda.
5. **Server-derived status** — `payment_status` dihitung dari data pembayaran, bukan diinput.
6. **Separate metrics** — revenue, cash received, receivables, expenses tidak boleh dicampur.
7. **Immutable expense history** — cancel dengan alasan, bukan hapus.

## Technical Standards

### Payment Methods & Verification

| Metode | Verification saat create | `reference_number` |
|---|---|---|
| `CASH` | Langsung `VERIFIED` oleh ADMIN/OWNER; `received_at=now()` | Opsional (boleh null) |
| `QRIS` | `PENDING`; diverifikasi manual | Wajib |
| `BANK_TRANSFER` | `PENDING`; diverifikasi manual | Wajib |

- `verification_status`: `PENDING`, `VERIFIED`, `REJECTED`.
- Hanya `PENDING` yang dapat di-verify/reject; `VERIFIED`/`REJECTED` final (koreksi via reversal).
- Verify: set `VERIFIED`, `verified_by`, `received_at=now()`, cek ulang overpayment, update status order, audit, notifikasi.
- Reject: set `REJECTED`, catat alasan di notes/audit; tidak dihitung.

### Perhitungan Status Pembayaran

```text
gross_verified = SUM(payments.amount WHERE verification_status = 'VERIFIED')
total_reversed = SUM(payment_reversals.amount untuk payment VERIFIED)
net_paid       = gross_verified - total_reversed
```

Aturan status order (server/RPC):

- Jika `total_amount = 0` -> `PAID` (kecuali order cancelled yang belum menangani refund; tetap ikuti aturan di bawah).
- Jika `net_paid = 0` dan `total_reversed > 0` dan `gross_verified > 0` -> `REFUNDED`.
- Jika `net_paid <= 0` -> `UNPAID`.
- Jika `net_paid < total_amount` -> `PARTIAL`.
- Jika `net_paid >= total_amount` -> `PAID` (overpayment dicegah sehingga seharusnya sama).

- Status dihitung ulang setiap create/verify/reject/reverse/recalculate dan disimpan di `orders.payment_status`.
- Overpayment dicegah dengan mempertimbangkan `net_paid + pending_amount + amount <= total_amount` saat create; saat verify dicek ulang terhadap `net_paid`.
- Jika `total_amount` turun di bawah `net_paid` karena recalculate, transaksi ditolak sampai ada reversal/refund.

### Reversal / Refund

- Hanya OWNER (`payments.reverse`), payment harus `VERIFIED`.
- `amount > 0`, `amount <= sisa net payment` (amount - total reversal sebelumnya).
- `reason` wajib.
- Insert `payment_reversals`, hitung ulang status order, audit, notifikasi.
- Full reversal -> status `REFUNDED` bila net_paid order menjadi 0; partial reversal dapat membuat status `PARTIAL`.
- Tidak ada update/delete pada `payments` atau `payment_reversals`.

### Expenses

- Kategori default: Bahan laundry, Listrik, Air, Gaji, Sewa, Perawatan mesin, Transportasi, Lain-lain.
- `expense_date` adalah tanggal lokal bisnis (`DATE`, `Asia/Jakarta`).
- ADMIN dapat melihat dan membuat (`expenses.view`, `expenses.create`); OWNER penuh (`expenses.manage`) untuk update/cancel.
- Cancel wajib alasan, set `status='CANCELLED'`, `cancelled_at`, `cancelled_by`, `cancellation_reason`; tidak dihapus.
- Laporan expense hanya menghitung `status='ACTIVE'`.
- Tidak ada hard delete.

### Definisi Metrik Keuangan (MVP)

| Metrik | Definisi |
|---|---|
| **Revenue** | `SUM(orders.total_amount)` untuk order dengan `order_status != 'CANCELLED'` dan `order_date` dalam periode (basis akrual operasional). |
| **Cash received** | `SUM(payments.amount)` berstatus `VERIFIED` dengan `received_at` dalam periode, dikurangi `SUM(payment_reversals.amount)` dengan `processed_at` dalam periode. Unverified tidak dihitung. |
| **Outstanding receivables** | Per akhir periode: `SUM(GREATEST(total_amount - net_paid_as_of_end, 0))` untuk order non-cancelled dengan `order_date <= akhir periode`. `net_paid_as_of_end` hanya menghitung pembayaran verified dengan `received_at <= akhir` dan reversal `processed_at <= akhir`. |
| **Expenses** | `SUM(expenses.amount)` dengan `status='ACTIVE'` dan `expense_date` dalam periode. |
| **Gross profit estimate** | `Revenue - inventory_usage_cost`, dengan `inventory_usage_cost = SUM(quantity * unit_cost)` transaksi `USAGE`/`WASTE` dalam periode (unit_cost snapshot saat transaksi). |
| **Net profit estimate** | `Revenue - Expenses`. Sesuai PRD; bukan double-entry. |

Catatan: definisi di atas adalah kebijakan pencatatan MVP; perubahan wajib ADR. `Gross profit estimate` dan `Net profit estimate` adalah estimasi, bukan laporan akuntansi resmi.

## Implementation Guidelines

- RPC `create_payment` (idempotent): lock order, hitung net/pending, validasi, insert payment, update status, audit.
- RPC `verify_payment` / `reject_payment`: lock payment + order, validasi status, update, hitung ulang, audit.
- RPC `reverse_payment`: lock payment + order, validasi amount, insert reversal, hitung ulang, audit.
- Idempotency key wajib untuk create payment dan reversal; response awal dikembalikan untuk key+body sama.
- Nomor pembayaran: `PAY-YYYYMMDD-0001` (tanggal `Asia/Jakarta`), UNIQUE, lock.
- Endpoint list pembayaran: filter tanggal, metode, status, order, pelanggan; pagination.
- Untuk laporan, hitung dalam satu RPC/view agar semua metrik memakai snapshot waktu yang sama; jangan menjumlahkan di beberapa query yang bisa tidak konsisten.
- UI menampilkan badge status dan riwayat; tombol verify/reverse hanya untuk role berizin.

## Business Rules

- FR-008, FR-010, AC-006, AC-009.
- BR-005 semua pembayaran punya nomor/referensi; BR-009 transaksi keuangan tidak dihapus; BR-014 verifikasi manual; BR-015 anti-duplikasi.
- Satu order dapat memiliki banyak pembayaran.
- Pembayaran verified tidak dapat diubah langsung.
- Unverified digital tidak dihitung sebagai paid/cash received.
- Piutang tidak boleh negatif; kelebihan bayar ditolak.

## Security Considerations

- Jangan menerima `verification_status`, `verified_by`, `received_at`, `payment_status` dari client.
- `payments.reverse` OWNER-only; verify/manage ADMIN+OWNER.
- Idempotency + lock mencegah double payment.
- Audit semua create/verify/reject/reverse/expense cancel dengan old/new.
- Rate limit endpoint pembayaran.
- Jangan log nomor referensi lengkap atau data sensitif; redaksi.

## Performance Considerations

- Index `payments(order_id)`, `payments(received_at)`, `payments(verification_status)`, `payment_reversals(payment_id)`, `expenses(expense_date, category_id)`.
- Agregasi laporan via RPC/view, bukan load semua row.
- List pembayaran/pengeluaran paginated.
- Hitung ulang status dalam transaksi yang sama; hindari trigger berantai yang berat.

## Accessibility Considerations

Form pembayaran: label jelas, format Rupiah terbaca, error terkait field, ringkasan sisa tagihan diumumkan. Tabel riwayat dapat diakses keyboard; status tidak hanya warna. Konfirmasi reversal menjelaskan dampak.

## Anti-Patterns

- Menghitung pembayaran verified + pending sebagai paid.
- Mengedit `payments.amount` setelah verified.
- Menghapus payment/expense untuk koreksi.
- `DELETE FROM expenses`.
- Menghitung cash received dari `orders.payment_status='PAID'` tanpa melihat tanggal pembayaran.
- Mencampur revenue dan cash received.
- Overpayment diterima tanpa refund/kredit.
- Status pembayaran diinput manual.

## Required Workflow

1. Tetapkan metode, status, dan formula.
2. Implementasi RPC create/verify/reject/reverse dengan lock + idempotency.
3. Implementasi expense + cancel.
4. Implementasi agregasi laporan dengan definisi di atas.
5. Test AC-006, AC-009, overpayment, duplikasi, reversal.
6. Update `docs/DATABASE.md`, `docs/API.md`, changelog.

## Testing Requirements

- Unit: status UNPAID/PARTIAL/PAID/REFUNDED; pending tidak dihitung; overpayment; reversal partial/full; total 0.
- Integration: create payment idempotent (key sama -> 1 row), key beda body -> 409.
- Integration: verify digital mengubah status; reject tidak dihitung.
- Integration: reverse hanya owner, alasan wajib, amount valid, status dihitung ulang.
- Integration: recalculate total lebih kecil dari net paid ditolak.
- Laporan: revenue vs cash vs receivables vs expenses terpisah; unverified tidak masuk cash; export sama dengan tampilan.
- Expense cancel tidak dihitung di laporan.

## Acceptance Criteria

- AC-006 dan AC-009 terpenuhi.
- Tidak ada duplikasi pembayaran pada retry.
- Pembayaran verified immutable.
- Semua metrik keuangan sesuai definisi dan konsisten.
- Expense tidak dapat dihapus.
- Audit lengkap.

## Deliverables

- Service/RPC payment, reversal, expense, report finance.
- Test unit/integration.
- Definisi metrik di `docs/ARCHITECTURE.md`/`docs/DATABASE.md`.
- Update API dan changelog.

## Definition of Done

- Test keuangan dan idempotency lulus.
- Review `security-engineer` dan `qa-engineer` selesai.
- Definisi metrik tidak ambigu dan terdokumentasi.
- Tidak ada jalur edit/delete transaksi terverifikasi.
- Dokumen diperbarui.

## Related Skills

`laundryos-order-pricing`, `laundryos-dashboard-reports`, `laundryos-inventory`, `laundryos-database`, `laundryos-api`, `laundryos-security`.
