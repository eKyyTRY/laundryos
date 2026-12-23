# ADR-0001 — RPC transaksional Fase 2: order, layanan, pelanggan, dan snapshot harga

- **Status:** Accepted
- **Tanggal:** 2026-12-23
- **Pemilik:** system-architect
- **Reviewer:** database-engineer, security-engineer, backend-engineer

## Context

Fase 2 membutuhkan pembuatan pesanan yang atomik (order, item snapshot, riwayat status, QR, audit, idempotency), perubahan harga layanan yang tercatat, serta koreksi/pembatalan pesanan dengan batas kewenangan yang jelas. Aplikasi tidak boleh menyusun total harga atau menulis beberapa tabel secara terpisah dari client.

## Decision

- Seluruh operasi multi-tabel Fase 2 dijalankan melalui RPC `SECURITY DEFINER SET search_path = ''`: `save_customer`, `set_customer_status`, `create_service`, `update_service`, `set_service_status`, `create_order`, `update_order`, `cancel_order`, `recalculate_order`, `generate_order_number`, dan `get_customer_stats`. Semua RPC memanggil `private.assert_permission(...)` dan menulis `audit_logs`.
- `private.build_order_items` memvalidasi layanan, jumlah, minimum quantity, maksimal satu item `PER_KG`, dan menghitung snapshot nama/tipe/harga/subtotal. Untuk `PER_KG`, quantity wajib sama dengan `coalesce(actual_weight, estimated_weight)`.
- `orders` mendapat kolom aditif `internal_notes` (tidak ditampilkan ke operator; hanya untuk pemegang `orders.update`/`orders.correct`).
- `create_order` menyimpan `idempotency_keys` per `(user_id, endpoint '/orders', key)`: key + hash sama mengembalikan `order_id` yang sama; hash berbeda menghasilkan `CONFLICT`.
- `update_order` mensyaratkan `orders.update` saat status `RECEIVED`, dan `orders.correct` + alasan wajib setelahnya. Item dibangun ulang dari harga layanan saat koreksi; total baru tidak boleh lebih kecil dari pembayaran terverifikasi (`OVERPAYMENT`). Pesanan `CANCELLED` ditolak di service.
- `recalculate_order` menghitung ulang total dari harga snapshot item (tidak mengambil harga layanan terbaru), dengan `orders.recalculate` dan audit bila total berubah.
- `cancel_order` wajib alasan, menolak `COMPLETED`/`CANCELLED`, dan mencatat riwayat status + audit.
- `get_customer_stats` menghitung total pesanan/belanja/dibayar dari pesanan non-`CANCELLED`; total dibayar memakai `private.order_net_paid` (pembayaran `VERIFIED` dikurangi reversal).
- Service layer menerapkan DTO role-aware: field finansial (`payment_status`, `total_amount`, `subtotal`, `unit_price_snapshot`, `discount`, `additional_charges`, `total_spending`, `total_paid`) di-null-kan tanpa `payments.view`.

## Consequences

- Total, snapshot, riwayat, QR, audit, dan idempotency selalu konsisten dalam satu transaksi.
- Koreksi owner atas item dapat memakai harga layanan terbaru saat item dibangun ulang; histori harga tetap tersimpan di `service_price_histories` dan audit `order.correct`.
- Halaman detail/daftar harus menghormati field `null` dari DTO untuk operator.
- `src/types/database.types.ts` perlu di-regenerate setelah database lokal tersedia.

## Alternatives

- Menghitung total di service TypeScript lalu insert multi-tabel: ditolak karena rawan race condition dan tidak atomik.
- Menyimpan `internal_notes` di tabel terpisah: ditolak karena tidak perlu join tambahan dan aksesnya sudah dijaga DTO + RLS.

## References

- `PRD.md` §7–§8, AC-002, AC-003, BR-013, BR-015
- `docs/DATABASE.md`, `docs/API.md`
- `supabase/migrations/20261223000004_phase2_rpcs.sql`, `20261223000005_customer_stats.sql`
