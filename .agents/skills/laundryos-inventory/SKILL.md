---
name: laundryos-inventory
description: Aturan inventaris LaundryOS untuk stok bahan, transaksi STOCK_IN/STOCK_OUT/ADJUSTMENT/PURCHASE/USAGE/WASTE, average cost, stok minimum, supplier, dan larangan stok negatif.
---

# LaundryOS Inventory

## Skill Name

`laundryos-inventory`

## Description

Skill ini mengatur pengelolaan bahan laundry: master item, kategori, supplier, pergerakan stok, penyesuaian, pengadaan, pemakaian, waste, perhitungan biaya rata-rata, peringatan stok minimum, dan riwayat stok.

## Purpose

Mengontrol pemakaian bahan, mencegah stok negatif, menjaga jejak audit setiap perubahan stok, dan menyediakan data biaya bahan untuk laporan.

## Project Context

Inventory dikelola OWNER; ADMIN dan OPERATOR hanya dapat melihat (sesuai permission matrix). Setiap perubahan `current_stock` wajib melalui `inventory_transactions`. Stok bukan angka yang diedit langsung. Biaya pemakaian bahan menjadi komponen `gross profit estimate`.

## Scope and Responsibilities

Mencakup:

- Master item, kategori, supplier (soft delete/nonaktif).
- Transaksi stok dan validasi tanda/quantity.
- Average purchase price.
- Low stock alert dan notifikasi.
- Riwayat stok dan laporan inventory.
- RPC atomik update stok + transaksi + audit.

Tidak mencakup pembelian sebagai expense (lihat `laundryos-payments-finance`).

## Core Principles

1. **Stock changes only via transaction** — `current_stock` tidak diedit langsung.
2. **No negative stock by default** — hanya boleh jika OWNER mengaktifkan setting `inventory.allow_negative_stock=true`.
3. **Lock before update** — row lock item saat menghitung saldo baru.
4. **Immutable ledger** — transaksi stok tidak dihapus/diedit; koreksi lewat ADJUSTMENT beralasan.
5. **Cost snapshot** — `unit_cost` disimpan saat transaksi untuk pemakaian/waste.
6. **Every movement audited** — transaksi + audit dalam satu transaksi DB.
7. **Owner-controlled policy** — perubahan setting stok negatif hanya OWNER + audit.

## Technical Standards

### Transaction Types

| Tipe | Arah | Quantity input | Efek stok | `unit_cost` |
|---|---|---|---|---|
| `STOCK_IN` | Masuk | > 0 | `+quantity` | Opsional; jika ada, update average |
| `PURCHASE` | Masuk | > 0 | `+quantity` | Wajib; update average |
| `STOCK_OUT` | Keluar | > 0 | `-quantity` | Opsional (snapshot) |
| `USAGE` | Keluar | > 0 | `-quantity` | Default `average_purchase_price`; snapshot |
| `WASTE` | Keluar | > 0 | `-quantity` | Default `average_purchase_price`; snapshot |
| `ADJUSTMENT` | Keduanya | signed (≠ 0) | `+quantity` (boleh negatif) | Opsional; wajib notes alasan |

- `quantity` disimpan sebagai nilai absolut untuk tipe non-adjustment; untuk `ADJUSTMENT` disimpan signed atau simpan absolut + arah? **Keputusan:** simpan signed untuk `ADJUSTMENT`, absolut untuk tipe lain. Dokumentasikan di API.
- `unit_cost` integer rupiah >= 0; nullable hanya jika tidak relevan.
- Average cost update untuk inbound ber-`unit_cost`:

```text
if old_stock <= 0: new_avg = unit_cost
else: new_avg = ROUND_HALF_UP((old_stock * old_avg + qty * unit_cost) / (old_stock + qty))
```

- `current_stock`, `minimum_stock`, `quantity` = `NUMERIC(12,2)`.
- Stok negatif: tolak jika `new_stock < 0` dan setting `inventory.allow_negative_stock` bukan `true`; jika diizinkan, tetap catat transaksi dan audit dengan flag.
- Low stock: `is_active = true AND current_stock <= minimum_stock`.
- SKU unik bila diisi (partial unique index).

### Master Data

- `inventory_items`: name, category_id, supplier_id, sku, unit, current_stock, minimum_stock, average_purchase_price, is_active.
- `inventory_categories`: name, description; soft delete via `is_active` (tambahkan bila perlu ADR) atau jangan hapus jika dipakai.
- `suppliers`: name, phone, address, notes; nonaktifkan, jangan hard delete jika direferensikan.
- Item yang sudah memiliki transaksi tidak boleh dihapus permanen; nonaktifkan.

## Implementation Guidelines

- RPC `record_inventory_transaction(p_item_id, p_type, p_quantity, p_unit_cost, p_reference_type, p_reference_id, p_notes, p_user_id)`:
  1. `SELECT ... FOR UPDATE` item.
  2. Validasi item aktif, tipe, quantity, unit_cost, notes untuk adjustment.
  3. Hitung delta dan `new_stock`.
  4. Tolak negatif bila tidak diizinkan.
  5. Update `current_stock`, `average_purchase_price` bila inbound berbiaya.
  6. Insert `inventory_transactions` dengan `unit_cost` snapshot.
  7. Insert audit; jika `new_stock <= minimum_stock`, buat notifikasi low stock (hindari spam).
- Endpoint:
  - `GET/POST /inventory`, `GET/PATCH /inventory/:id`.
  - `POST /inventory/:id/transactions`, `GET /inventory/:id/history`.
  - `GET /inventory/alerts`.
  - Ekstensi terdokumentasi: `/inventory/categories`, `/inventory/suppliers`.
- `PATCH /inventory/:id` tidak boleh mengubah `current_stock` atau `average_purchase_price`; field itu hanya berubah lewat transaksi.
- Transaksi yang mereferensikan order (mis. USAGE) menyimpan `reference_type='order'`, `reference_id=order.id`.
- Low stock notification diduplikasi dicegah: cek notifikasi belum dibaca untuk item yang sama dalam periode singkat.

## Business Rules

- FR-009, AC-007.
- BR-008 setiap perubahan stok menghasilkan inventory transaction.
- Stok awal item baru: buat melalui transaksi `STOCK_IN`/`PURCHASE`/`ADJUSTMENT`, bukan set `current_stock` langsung.
- `USAGE`/`WASTE` untuk order harus merujuk order yang valid dan tidak cancelled.
- Koreksi stok hanya lewat `ADJUSTMENT` dengan notes alasan.
- `inventory.allow_negative_stock` default `false`; hanya OWNER dapat mengubah, tercatat audit.

## Security Considerations

- Hanya OWNER (`inventory.manage`) yang boleh create/update item dan mencatat transaksi; ADMIN/OPERATOR read-only.
- Jangan menerima `current_stock` atau `average_purchase_price` dari body update item.
- Validasi `reference_id` sesuai tipe referensi; jangan IDOR.
- Audit semua transaksi, perubahan setting, dan perubahan master.
- Rate limit tidak krusial tetapi validasi quantity mencegah overflow.

## Performance Considerations

- Index `inventory_items(category_id)`, `inventory_items(supplier_id)`, `inventory_items(is_active)`.
- Index `inventory_transactions(inventory_item_id, created_at desc)`.
- Low stock query memakai index/partial index dan filter `is_active`.
- Riwayat stok dipaginasi; jangan memuat semua transaksi.
- Laporan inventory agregasi di DB.

## Accessibility Considerations

Form transaksi harus menjelaskan arah stok ("menambah" vs "mengurangi") dengan teks, bukan hanya tanda +/-. Peringatan stok rendah harus dapat dibaca screen reader dan tidak hanya warna merah.

## Anti-Patterns

- Edit `current_stock` langsung lewat PATCH.
- Menghapus transaksi stok untuk koreksi.
- Stok negatif tanpa setting owner.
- Average cost dihitung di client.
- Hard delete item/supplier yang punya histori.
- `USAGE` tanpa referensi order yang valid.
- Notifikasi low stock dikirim berulang setiap query.

## Required Workflow

1. Tentukan tipe transaksi, arah, dan aturan biaya.
2. Implementasi RPC dengan lock + validasi negatif + average cost.
3. Implementasi master item/kategori/supplier.
4. Implementasi endpoint + low stock alert.
5. Test AC-007, average cost, adjustment, konkurensi.
6. Update `docs/API.md`, `docs/DATABASE.md`, changelog.

## Testing Requirements

- Unit: delta tiap tipe, average cost (stok 0, stok >0), negatif ditolak/diizinkan.
- Integration: 20 - 5 = 15; transaksi tercatat; audit.
- Integration: dua stock-out bersamaan tidak menghasilkan stok negatif.
- Integration: adjustment wajib notes; koreksi menambah/mengurangi.
- Integration: `PATCH` item tidak mengubah stok.
- Integration: low stock notification dibuat sekali.
- Authorization: admin/operator tidak dapat mencatat transaksi.

## Acceptance Criteria

- AC-007 terpenuhi.
- Setiap perubahan stok memiliki transaksi.
- Stok negatif ditolak kecuali setting owner.
- Average cost benar dan tersimpan.
- Low stock alert akurat.
- Tidak ada hard delete histori.

## Deliverables

- RPC inventory, service, endpoint, UI master/transaksi.
- Test unit/integration.
- Update dokumentasi.

## Definition of Done

- Test stok, konkurensi, dan otorisasi lulus.
- Review `security-engineer` dan `qa-engineer` selesai.
- Tidak ada jalur update stok langsung.
- Dokumen dan changelog diperbarui.

## Related Skills

`laundryos-database`, `laundryos-api`, `laundryos-payments-finance`, `laundryos-dashboard-reports`, `laundryos-notifications-audit`, `laundryos-security`.
