---
name: laundryos-order-pricing
description: Aturan pesanan dan harga LaundryOS untuk kiloan/satuan, snapshot harga, berat aktual, diskon, biaya tambahan, pembulatan, dan pembuatan pesanan atomik.
---

# LaundryOS Order & Pricing

## Skill Name

`laundryos-order-pricing`

## Description

Skill ini mengatur pembuatan dan perubahan pesanan, item layanan kiloan/satuan/fixed, perhitungan harga, snapshot historis, berat aktual vs estimasi, diskon, biaya tambahan, pembulatan, serta aturan edit dan pembatalan.

## Purpose

Memastikan setiap rupiah di pesanan dihitung benar, konsisten, dapat diaudit, dan tidak berubah karena perubahan harga layanan di kemudian hari.

## Project Context

Pesanan dibuat ADMIN/OWNER di outlet. Satu pesanan dapat berisi beberapa item layanan. Berat aktual dicatat saat penimbangan. Harga layanan dapat berubah kapan saja oleh OWNER. Semua uang integer rupiah. Zona waktu `Asia/Jakarta`.

## Scope and Responsibilities

Mencakup:

- Validasi item layanan aktif dan pricing type.
- Perhitungan subtotal item, subtotal pesanan, total.
- Snapshot nama, tipe harga, harga satuan, quantity, unit.
- Berat aktual/estimasi dan recalculate.
- Diskon, biaya tambahan, pembulatan.
- Aturan edit, cancel, dan koreksi.
- Pembuatan order + item + QR + history + audit secara atomik.

Tidak mencakup workflow setelah RECEIVED (lihat `laundryos-workflow`), pembayaran (`laundryos-payments-finance`), atau QR (`laundryos-qr-receipt`).

## Core Principles

1. **Server menghitung harga** — client tidak pernah mengirim total final sebagai kebenaran.
2. **Snapshot immutable** — `order_items` menyimpan harga/nama/tipe saat transaksi.
3. **Berat aktual mengalahkan estimasi** — jika `actual_weight` ada, gunakan itu.
4. **Integer rupiah** — tidak ada float untuk uang.
5. **Atomic order creation** — order, items, QR, history, audit dalam satu transaksi.
6. **Explicit edit policy** — pesanan yang sudah diproses tidak dapat diedit sembarangan.
7. **No negative total** — total tidak boleh negatif.

## Technical Standards

### Pricing Types

| Tipe | Quantity | Unit | Subtotal |
|---|---|---|---|
| `PER_KG` | berat kg (`actual_weight` atau estimasi sementara) | `kg` | `round(quantity × unit_price_snapshot)` |
| `PER_ITEM` | jumlah item | `pcs` | `quantity × unit_price_snapshot` |
| `FIXED` | jumlah paket/item (default 1) | `pcs` | `quantity × unit_price_snapshot` |

- `unit_price_snapshot` = `services.current_price` saat order dibuat/diedit.
- `service_name_snapshot`, `pricing_type_snapshot` disimpan.
- **Maksimal satu item `PER_KG` per pesanan.** `actual_weight` adalah berat total untuk item tersebut, sehingga beberapa item `PER_KG` dalam satu order akan menagih berat yang sama berulang kali. Jika owner membutuhkan beberapa layanan kiloan dalam satu pesanan, kebijakan alokasi berat per item wajib ADR dan perubahan schema.
- `minimum_quantity`: jika > 0, quantity item tidak boleh kurang; tolak dengan `422`, jangan bulatkan diam-diam.
- `quantity` dan berat `NUMERIC(12,2)`; harga `BIGINT`.
- Pembulatan: `ROUND_HALF_UP` ke rupiah terdekat untuk hasil perkalian berat × harga; default setting `pricing.rounding = ROUND_HALF_UP`.
- Diskon dan biaya tambahan integer >= 0; diskon tidak boleh melebihi `subtotal + additional_charges`.
- Total = `subtotal + additional_charges - discount`; minimal 0.
- `subtotal` order = jumlah subtotal semua item.

### Order Number

- Format default `LDR-YYYYMMDD-0001`, tanggal `Asia/Jakarta`.
- Dibuat oleh RPC `generate_order_number` dengan lock/advisory lock per tanggal; UNIQUE constraint tetap menjadi pengaman akhir.
- Jangan memakai `count(*)+1` tanpa lock.

### Berat

- `estimated_weight` opsional untuk estimasi awal.
- `actual_weight` wajib untuk item `PER_KG` sebelum pesanan meninggalkan `RECEIVED` (RECEIVED -> SORTING).
- Saat `actual_weight` disimpan, recalculate semua item `PER_KG` dan total.
- Jika `actual_weight` belum ada, total berbasis estimasi bersifat sementara; UI wajib menandai "Estimasi" dan tidak boleh disebut tagihan final.
- Perubahan berat setelah pembayaran: hitung ulang; jika `total_amount < net_paid`, tolak dan minta reversal/refund; jika total naik, status bayar dihitung ulang.

### Edit & Cancel Policy

- ADMIN boleh mengubah item, berat, diskon, biaya tambahan, catatan selama status `RECEIVED`.
- Setelah `RECEIVED`, perubahan komersial hanya oleh OWNER melalui koreksi beralasan + audit (`orders.correct`), dan tidak boleh melanggar gate pembayaran/QC.
- Perubahan setelah `COMPLETED`/`CANCELLED` hanya koreksi khusus OWNER dengan alasan, audit old/new; data histori tidak dihapus.
- Cancel: ADMIN/OWNER, status non-terminal, wajib `cancellation_reason`; set `order_status=CANCELLED`, `cancelled_at`, catat history + audit. Pembayaran yang sudah masuk diselesaikan lewat reversal/refund.
- Order `CANCELLED` tidak dihitung revenue; pembayaran yang belum direfund tetap terlihat sebagai kewajiban di laporan operasional.

## Implementation Guidelines

### Create Order

Input: `customer_id`, `order_date` (default now), `due_date` (default dari settings), `estimated_weight?`, `actual_weight?`, `items[]` (`service_id`, `quantity?`, `notes?`), `additional_charges`, `discount`, `notes`, `internal_notes`.

1. Validasi Zod + customer aktif + layanan aktif.
2. Tolak jika terdapat lebih dari satu item `PER_KG`.
3. Untuk `PER_KG`, ambil `actual_weight`; jika null gunakan `estimated_weight` sebagai provisional; tolak jika keduanya null.
4. Untuk `PER_ITEM`/`FIXED`, wajib `quantity > 0` dan >= `minimum_quantity`.
5. Hitung snapshot & subtotal di server; abaikan harga/total dari client.
6. Panggil RPC `create_order` yang mengunci counter nomor, insert order, items, QR, history `RECEIVED`, audit.
7. Kembalikan detail order; QR dibuat dalam transaksi yang sama.

### Recalculate

- `POST /orders/:id/recalculate` (OWNER/ADMIN, `orders.recalculate`) hanya menghitung ulang dari data tersimpan; tidak menerima total dari client.
- Jika order sudah punya pembayaran, terapkan aturan overpayment.
- Catat audit jika total berubah.

### Read Model

- List: filter `search` (nomor, nama pelanggan, telepon), status, payment_status, customer, tanggal, sort allowlist.
- Detail: tampilkan snapshot item, riwayat, pembayaran (sesuai izin), QC, QR link.
- Operator hanya menerima field operasional.

## Business Rules

- BR-001 nomor unik; BR-002 snapshot; BR-003 berat aktual; BR-007 cancel wajib alasan; BR-012 harga historis tidak berubah; BR-013 koreksi selesai khusus; BR-015 anti-duplikasi.
- AC-003: 5 kg × Rp7.000 = Rp35.000; 2 × Rp20.000 = Rp40.000.
- Perubahan `services.current_price` tidak boleh menyentuh `order_items` lama.
- Pesanan tidak boleh dibuat untuk layanan nonaktif, kecuali koreksi owner pada order lama.

## Security Considerations

- Jangan percaya `unit_price`, `subtotal`, `total_amount`, `payment_status` dari body.
- Cek customer dan service ID valid; jangan membocorkan data pelanggan lain.
- RPC memvalidasi permission dan menulis audit.
- Batasi `internal_notes` dari operator; jangan kirim ke role tanpa izin.
- Create order wajib mendukung `Idempotency-Key` (lihat `docs/API.md`) untuk mencegah double submit.

## Performance Considerations

- Insert item dalam batch; satu RPC untuk seluruh order.
- Index `orders(order_number)`, `orders(customer_id, order_date desc)`, `orders(order_status, due_date)`.
- List memakai pagination server-side dan `count` hanya bila perlu.
- Jangan memuat semua item untuk list; ambil ringkasan (jumlah item, layanan utama) via view/RPC.

## Accessibility Considerations

Form item harus dapat dioperasikan keyboard, label jelas, error per item, dan ringkasan total diumumkan saat berubah. Jangan mengandalkan warna untuk menandai "Estimasi".

## Anti-Patterns

- Menghitung total di React lalu mengirim `total_amount` ke server.
- Menyimpan harga terkini di `order_items` tanpa snapshot.
- Memakai estimasi berat setelah berat aktual tersedia.
- `count(*)+1` untuk nomor order.
- Menghapus item order setelah diproses.
- Mengizinkan diskon melebihi subtotal.
- Mengubah order `COMPLETED` tanpa audit/alasan.
- Menyimpan uang di `numeric`/`float` atau format string "Rp75.000".

## Required Workflow

1. Validasi aturan harga dan item.
2. Rancang payload RPC dan error domain.
3. Implementasi perhitungan di service + RPC (server-authoritative).
4. Implementasi UI form dengan ringkasan total dari server.
5. Test unit kalkulasi, integration atomicity, dan AC-002/AC-003.
6. Update `docs/API.md`, `docs/DATABASE.md`, changelog.

## Testing Requirements

- Unit: PER_KG, PER_ITEM, FIXED, pembulatan, diskon, biaya tambahan, minimum quantity, total 0.
- Unit: dua item PER_KG dalam satu order ditolak.
- Unit: berat aktual menggantikan estimasi; recalculate setelah berat berubah.
- Integration: create order atomik (gagal item -> tidak ada order), nomor unik bersamaan, snapshot tidak berubah setelah update harga.
- Integration: edit setelah RECEIVED ditolak untuk admin; owner correction beralasan tercatat.
- Cancel: alasan wajib, status/history/audit benar.
- Pembayaran + recalculate: overpayment ditolak.

## Acceptance Criteria

- AC-002, AC-003 terpenuhi.
- Total selalu dihitung server dan cocok dengan snapshot.
- Perubahan harga layanan tidak mengubah order lama.
- Nomor order unik pada request bersamaan.
- Cancel tanpa alasan ditolak.
- Audit dan history tercatat.

## Deliverables

- Service order/pricing, RPC, schema Zod, DTO.
- UI form order + ringkasan harga.
- Test unit/integration.
- Dokumentasi order/pricing.

## Definition of Done

- Semua test harga dan atomicity lulus.
- Tidak ada perhitungan harga di client sebagai sumber kebenaran.
- Snapshot, berat aktual, dan audit terverifikasi.
- Review `system-architect`, `security-engineer`, `qa-engineer` selesai.
- Dokumen dan changelog diperbarui.

## Related Skills

`laundryos-workflow`, `laundryos-payments-finance`, `laundryos-qr-receipt`, `laundryos-master-data`, `laundryos-api`, `laundryos-database`.
