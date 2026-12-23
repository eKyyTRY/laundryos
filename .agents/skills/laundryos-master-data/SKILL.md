---
name: laundryos-master-data
description: Aturan master data LaundryOS untuk pelanggan dan layanan, pencarian, histori harga, snapshot transaksi, soft delete, dan statistik pelanggan.
---

# LaundryOS Master Data

## Skill Name

`laundryos-master-data`

## Description

Skill ini mengatur pengelolaan data pelanggan dan layanan laundry, termasuk pencarian nomor telepon, histori harga layanan, penonaktifan tanpa menghapus histori, dan statistik pelanggan.

## Purpose

Menjaga data master tetap bersih, dapat dicari, konsisten, dan tidak merusak transaksi historis ketika data berubah.

## Project Context

Pelanggan walk-in tanpa akun. Nomor telepon dapat digunakan sebagai identitas pencarian. Layanan memiliki `pricing_type` (`PER_KG`, `PER_ITEM`, `FIXED`), harga, minimum quantity, estimasi durasi, dan status aktif. ADMIN mengelola pelanggan; OWNER mengelola layanan dan harga.

## Scope and Responsibilities

Mencakup:

- CRUD/soft delete pelanggan.
- CRUD/nonaktifkan layanan.
- Perubahan harga + `service_price_histories`.
- Pencarian, filter, pagination.
- Riwayat transaksi dan statistik pelanggan.
- Validasi normalisasi telepon.

Tidak mencakup order/pricing (lihat `laundryos-order-pricing`) atau akun karyawan (`laundryos-administration`).

## Core Principles

1. **Never break history** — layanan yang dipakai tidak dihapus; nonaktifkan.
2. **Price history is mandatory** — setiap perubahan harga menulis histori.
3. **Snapshot at transaction** — order menyimpan harga/nama/tipe; master boleh berubah.
4. **Searchable identity** — telepon dinormalisasi untuk pencarian, tanpa mengorbankan format tampilan.
5. **Soft delete** — nonaktifkan, jangan hapus data yang direferensikan.
6. **Validation at boundary** — Zod untuk nama, telepon, harga, durasi, kategori.
7. **Role-aware** — customer dikelola OWNER/ADMIN; service dikelola OWNER.

## Technical Standards

### Customers

- Field: `name` (wajib, 2–120), `phone` (opsional? PRD mencantumkan; untuk walk-in sebaiknya wajib divalidasi bila diisi), `address?`, `notes?`, `is_active`, timestamps.
- Normalisasi telepon: simpan `phone` apa adanya untuk tampilan; tambahkan kolom/index `phone_normalized` (ADR) atau gunakan ekspresi `regexp_replace(phone, '[^0-9+]', '', 'g')` untuk pencarian. Rekomendasi: kolom generated `phone_normalized` + index.
- Format Indonesia: terima `08...`, `+628...`, `628...`; normalisasi ke `628...` untuk pencarian. Jangan menolak variasi umum.
- Duplikat: tidak ada unique constraint keras pada telepon (satu nomor bisa dipakai keluarga); tampilkan peringatan duplikat saat create. Jika owner memutuskan unik, dokumentasikan ADR.
- Pencarian: nama (case-insensitive, prefix/trigram) dan telepon ternormalisasi.
- Nonaktifkan pelanggan: `is_active=false`; pelanggan nonaktif tidak dapat dipilih untuk order baru, tetapi histori tetap terlihat.
- Statistik pelanggan: total order (non-cancelled), total belanja (net paid atau revenue? **Keputusan:** total belanja = `SUM(total_amount)` order non-cancelled; tampilkan juga total dibayar = net paid), frekuensi order, order terakhir.

### Services

- Field: `name` (wajib), `description`, `category`, `pricing_type`, `current_price` (BIGINT >= 0), `minimum_quantity` (NUMERIC >= 0), `estimated_duration_hours` (INTEGER >= 0), `is_active`.
- `pricing_type` enum: `PER_KG`, `PER_ITEM`, `FIXED`.
- `current_price` untuk `PER_KG` = harga per kg; `PER_ITEM` = harga per item; `FIXED` = harga paket/item.
- Kategori bebas (mis. Cuci, Setrika, Bed Cover, Sepatu) atau tabel kategori jika owner membutuhkan; MVP string kategori dengan saran.
- Perubahan harga:
  1. Lock service.
  2. Update `current_price`.
  3. Insert `service_price_histories(old_price, new_price, changed_by, changed_at, reason?)`.
  4. Audit `service.price.changed`.
  5. Semua dalam satu RPC/transaksi.
- Perubahan nama/tipe/kategori/durasi tidak mengubah snapshot order lama.
- Nonaktifkan layanan: `is_active=false`; tidak muncul di pilihan order baru; tetap tampil di histori.
- Hapus permanen hanya jika belum pernah dipakai (`NOT EXISTS order_items`), dan tetap lebih baik nonaktifkan.

## Implementation Guidelines

- Endpoint sesuai PRD §9.3–§9.4; list mendukung `search`, `is_active`, `category`, `pricing_type`, pagination, sort allowlist.
- `PATCH /customers/:id/status` dan `PATCH /services/:id/status` untuk aktivasi/nonaktifkan; audit.
- `GET /customers/:id/orders`: riwayat order pelanggan, paginated, hanya field sesuai role.
- `GET /services/:id/price-history`: histori harga, paginated, urut terbaru.
- Service mengembalikan DTO; jangan mengirim row mentah dengan kolom internal.
- UI: form pelanggan dengan pencarian duplikat; form layanan dengan preview harga; riwayat harga di detail layanan.

## Business Rules

- FR-004, FR-005, BR-002, BR-012.
- Harga layanan historis tidak boleh berubah.
- Layanan nonaktif tidak dapat dipakai order baru.
- Pelanggan nonaktif tidak dapat dipakai order baru.
- Harga dan minimum quantity tidak boleh negatif; `PER_KG` unit `kg`; lainnya `pcs`.
- Perubahan harga wajib alasan? PRD `reason` nullable; rekomendasi wajib di UI untuk audit, tetapi schema nullable. Terima opsional, tampilkan di histori.

## Security Considerations

- Customers: OWNER/ADMIN manage; OPERATOR view terbatas (nama, telepon bila perlu operasional; tanpa riwayat pembayaran).
- Services: OWNER manage; ADMIN/OPERATOR view.
- Jangan menerima `changed_by` dari client.
- PII pelanggan tidak boleh muncul di log; audit redaksi.
- Rate limit pencarian untuk mencegah enumerasi massal.

## Performance Considerations

- Index `customers(phone_normalized)`, `customers(lower(name))`, `services(is_active, category)`.
- Pencarian nama dengan `pg_trgm` jika data besar.
- List layanan kecil; cache katalog aktif per request.
- Riwayat harga/pelanggan paginated; jangan memuat semua order pelanggan.

## Accessibility Considerations

Form pelanggan/layanan: label jelas, pesan error spesifik, input telepon dengan `inputmode="tel"`, harga dengan `inputmode="numeric"`. Tabel riwayat dapat diakses keyboard dan memiliki heading.

## Anti-Patterns

- Hard delete layanan yang sudah dipakai order.
- Mengubah `current_price` tanpa histori.
- Menyimpan harga layanan di order sebagai referensi hidup (bukan snapshot).
- Menolak variasi format nomor telepon Indonesia.
- Pencarian `ILIKE '%...%'` tanpa index pada data besar.
- Operator melihat total belanja pelanggan.
- Menghapus pelanggan yang punya order.

## Required Workflow

1. Definisikan field, validasi, dan aturan duplikat.
2. Implementasi RPC perubahan harga + histori + audit.
3. Implementasi endpoint list/detail/status/history.
4. Implementasi UI dengan pencarian dan empty state.
5. Test snapshot, histori harga, soft delete, role.
6. Update `docs/API.md`, `docs/DATABASE.md`, changelog.

## Testing Requirements

- Unit: validasi telepon, normalisasi, harga, minimum quantity.
- Integration: update harga menulis histori + audit; order lama tidak berubah.
- Integration: layanan nonaktif ditolak untuk order baru; pelanggan nonaktif ditolak.
- Integration: hard delete layanan terpakai ditolak.
- Authorization: admin tidak bisa ubah layanan; operator tidak bisa manage pelanggan.
- Search: nama/telepon, pagination, filter aktif.

## Acceptance Criteria

- FR-004, FR-005, BR-012 terpenuhi.
- Histori harga lengkap dan tidak dapat diubah.
- Soft delete/nonaktif bekerja tanpa merusak histori.
- Pencarian pelanggan akurat.
- Role akses teruji.

## Deliverables

- Service, RPC, endpoint, UI pelanggan/layanan.
- Test unit/integration.
- Dokumentasi.

## Definition of Done

- Test snapshot, histori, soft delete, otorisasi lulus.
- Tidak ada hard delete histori.
- Review desain/QA selesai.
- Dokumen dan changelog diperbarui.

## Related Skills

`laundryos-order-pricing`, `laundryos-auth-rbac`, `laundryos-database`, `laundryos-api`, `laundryos-ux-writing`.
