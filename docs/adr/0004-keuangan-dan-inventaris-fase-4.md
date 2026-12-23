# ADR-0004 — Keuangan dan inventaris transaksional Fase 4

- **Status:** Accepted
- **Tanggal:** 2026-12-23
- **Pemilik:** system-architect
- **Reviewer:** backend-engineer, database-engineer, security-engineer, product-manager

## Context

Fase 4 — Financial Management mencakup pembayaran (tunai, QRIS, transfer bank), verifikasi/penolakan/reversal, pengeluaran operasional, serta inventaris (item, kategori, supplier, transaksi stok, average cost, low stock).

Aturan PRD yang relevan:

- Pembayaran digital `PENDING` tidak dihitung sebagai pembayaran sah sampai diverifikasi.
- Pembayaran terverifikasi tidak boleh diedit/dihapus; koreksi lewat reversal beralasan.
- Setiap perubahan status pesanan, pembayaran, pengeluaran, dan stok menulis audit log.
- Setiap pergerakan stok wajib menghasilkan `inventory_transactions`; stok saat ini hanya berubah melalui transaksi.
- Operasi multi-tabel wajib atomik melalui RPC transaksional.
- Pembatalan pengeluaran beralasan dan tidak menghapus data.

## Decision

1. **Siklus pembayaran melalui RPC transaksional**
   - `create_payment` (permission `payments.manage`, wajib `Idempotency-Key`) membuat nomor `PAY-YYYYMMDD-0001`, mengunci pesanan, menolak pesanan `CANCELLED`, dan mencegah overpayment dengan memperhitungkan pembayaran `VERIFIED` bersih dikurangi reversal ditambah pembayaran `PENDING`.
   - `CASH` langsung `VERIFIED` dengan `received_at = now()` dan `verified_by = auth.uid()`; `QRIS`/`BANK_TRANSFER` berstatus `PENDING` dan wajib `reference_number`.
   - `verify_payment` dan `reject_payment` hanya berlaku untuk `PENDING`; `VERIFIED`/`REJECTED` final (`PAYMENT_NOT_EDITABLE`). Reject wajib alasan dan dicatat ke `notes`.
   - `reverse_payment` khusus `payments.reverse` (OWNER), wajib alasan dan `Idempotency-Key`, hanya untuk pembayaran `VERIFIED`, nominal tidak boleh melebihi sisa yang dapat dibalik, dan menambah baris `payment_reversals` tanpa mengubah/menghapus `payments`.
   - `payment_status_for_order` menghitung ulang status dari total, pembayaran `VERIFIED`, dan reversal: `PAID`, `REFUNDED`, `UNPAID`, atau `PARTIAL`.

2. **Pengeluaran tanpa hard delete**
   - `save_expense` membuat (`expenses.create`) atau mengubah (`expenses.manage`, OWNER) pengeluaran; perubahan pada pengeluaran `CANCELLED` ditolak (`INVALID_TRANSITION`). Idempotency opsional saat insert.
   - `cancel_expense` (`expenses.manage`) mengisi `status = 'CANCELLED'`, `cancelled_at`, `cancelled_by`, dan `cancellation_reason`; pembatalan ulang ditolak `CONFLICT`.

3. **Inventaris berbasis transaksi**
   - `record_inventory_transaction` (`inventory.manage`, OWNER) mengunci item (`FOR UPDATE`), menolak item nonaktif, menghitung delta per tipe (`STOCK_IN`/`PURCHASE` menambah, `STOCK_OUT`/`USAGE`/`WASTE` mengurangi, `ADJUSTMENT` memakai `quantity` signed), dan mewajibkan `notes` untuk `ADJUSTMENT` serta `unit_cost` untuk `PURCHASE`.
   - `quantity` pada `inventory_transactions` disimpan signed untuk `ADJUSTMENT` dan absolut untuk tipe lain; constraint `inventory_transactions_quantity_positive` diganti `inventory_transactions_quantity_nonzero` + constraint catatan `ADJUSTMENT`.
   - Average cost diperbarui hanya untuk transaksi masuk berbiaya: `old_stock <= 0 -> unit_cost`, selain itu `ROUND_HALF_UP((old_stock * old_avg + qty * unit_cost) / (old_stock + qty))`. `USAGE`/`WASTE` tanpa `unit_cost` memakai snapshot `average_purchase_price`.
   - Stok negatif ditolak (`NEGATIVE_STOCK`) kecuali setting `inventory.allow_negative_stock = true` (diatur OWNER lewat `set_inventory_negative_policy`, permission `settings.manage`, tercatat audit). Constraint `inventory_items_current_stock_non_negative` dihapus karena kebijakan kini bergantung pada setting; validasi dilakukan di RPC.
   - `save_inventory_item` tidak pernah mengubah `current_stock`/`average_purchase_price`; SKU unik partial; kategori nama unik case-insensitive.
   - Low stock (`is_active && current_stock <= minimum_stock`) memicu `private.notify_low_stock` ke pemegang `inventory.view` selain pelaku dengan deduplikasi notifikasi belum dibaca per item dalam 24 jam.

4. **Notifikasi dan audit**
   - Notifikasi baru: `PAYMENT_PENDING`, `PAYMENT_VERIFIED`, `PAYMENT_UNPAID`, `EXPENSE_CANCELLED`, `LOW_STOCK`.
   - Audit baru: `payment.create/verify/reject/reverse`, `expense.create/update/cancel`, `inventory_category.create/update`, `supplier.create/update`, `inventory_item.create/update`, `inventory.transaction.create`, `settings.update` (kebijakan stok negatif).

5. **Semua RPC** memakai `SECURITY DEFINER SET search_path = ''`, `revoke all ... from public`, dan `grant execute ... to authenticated, service_role`.

## Consequences

- Status pembayaran, saldo terbayar bersih, dan stok selalu konsisten dengan data transaksi; UI dan laporan tidak perlu menghitung ulang di client.
- Pembayaran dan reversal tetap append-only; koreksi hanya melalui reversal dengan jejak audit.
- Stok negatif hanya mungkin bila OWNER secara eksplisit mengaktifkan kebijakan; perubahan kebijakan tercatat di audit.
- Route handler, server action, dan RPC memakai jalur yang sama; operator tidak menerima field finansial karena DTO role-aware.
- Pengujian semantik Fase 4 dijalankan di PGlite (67 pemeriksaan tambahan, total 168) karena Docker/PostgreSQL tidak tersedia di lingkungan pengembangan saat ini.

## Alternatives

- **Menghitung status pembayaran di service layer:** ditolak karena beberapa RPC dan trigger harus berbagi definisi yang sama; fungsi database menjadi satu sumber kebenaran.
- **Menghapus pembayaran/pengeluaran sebagai koreksi:** ditolak oleh PRD (audit trail append-only); reversal dan pembatalan beralasan dipakai.
- **Menjaga constraint stok non-negatif di tabel:** ditolak karena kebijakan stok negatif dapat diaktifkan OWNER lewat setting; validasi dipindahkan ke RPC dengan lock baris.

## References

- `PRD.md` §7–§8 (pembayaran, pengeluaran, inventaris)
- `docs/DATABASE.md` §4.11, §5, §8
- `docs/API.md` §6.6, §6.7, §6.8, §8
- Migration `supabase/migrations/20261223000007_phase4_finance_inventory_rpcs.sql`
- `.agents/skills/laundryos-payments-finance/SKILL.md`, `laundryos-inventory/SKILL.md`, `laundryos-notifications-audit/SKILL.md`
