---
name: laundryos-database
description: Standar database LaundryOS untuk schema PostgreSQL, migration, constraint, index, enum, RLS, seed, dan RPC transaksional yang menjaga integritas data.
---

# LaundryOS Database

## Skill Name

`laundryos-database`

## Description

Skill ini mengatur desain dan perubahan database LaundryOS: konvensi kolom, migration, constraint, index, RLS, seed, tipe data uang/waktu, serta fungsi transaksional untuk operasi kritis.

## Purpose

Menjamin integritas data transaksi laundry, mencegah duplikasi, menjaga histori, dan memastikan query aman serta cepat.

## Project Context

Database: Supabase PostgreSQL. Primary key UUID, waktu `TIMESTAMPTZ`, uang `BIGINT` rupiah, quantity/weight `NUMERIC`. Tabel mengikuti PRD §7–§8. Perubahan schema wajib migration dan persetujuan `system-architect` + review `security-engineer`.

## Scope and Responsibilities

Mencakup:

- Migration SQL, constraint, index, trigger, view, function/RPC.
- RLS policy dan helper permission.
- Seed role, permission, kategori, template QC, settings default.
- Tipe generated Supabase.
- Rencana rollback/forward-fix.

Tidak mencakup aturan bisnis di service (lihat skill domain) atau UI.

## Core Principles

1. **Integrity in the database** — unique, foreign key, check, not null, dan enum/check constraint wajib untuk invariant penting.
2. **Money is integer rupiah** — `BIGINT`, tidak ada `FLOAT`/`DOUBLE` untuk uang.
3. **History is immutable** — transaksi keuangan, pembayaran, stok, status, audit tidak dihapus; koreksi lewat reversal/status.
4. **Atomic commands** — operasi multi-tabel dalam satu fungsi/transaksi.
5. **Least privilege** — RLS aktif; grant minimal; `SECURITY DEFINER` hanya bila perlu.
6. **Expand then contract** — migration produksi aman dan dapat di-rollback/forward-fix.
7. **Index for real queries** — index berdasarkan pola query dan filter utama.

## Technical Standards

- Nama tabel snake_case plural; kolom snake_case; FK `<entity>_id`.
- `id uuid primary key default gen_random_uuid()`.
- `created_at timestamptz not null default now()`; `updated_at` dengan trigger.
- Status memakai PostgreSQL enum atau `CHECK`; nilai persis seperti PRD.
- `orders.order_status`: `RECEIVED, SORTING, WASHING, DRYING, IRONING, QUALITY_CONTROL, PACKAGING, READY_FOR_PICKUP, COMPLETED, CANCELLED`.
- `orders.payment_status`: `UNPAID, PARTIAL, PAID, REFUNDED`.
- `payments.payment_method`: `CASH, QRIS, BANK_TRANSFER`.
- `payments.verification_status`: `PENDING, VERIFIED, REJECTED`.
- `services.pricing_type`: `PER_KG, PER_ITEM, FIXED`.
- `inventory_transactions.transaction_type`: `STOCK_IN, STOCK_OUT, ADJUSTMENT, PURCHASE, USAGE, WASTE`.
- `quality_checks.status`: `DRAFT, PASSED, FAILED`.
- Nominal default `0`; quantity/weight `numeric(12,2)`; harga `bigint check (>= 0)`.
- `order_number` dan `payment_number` unik; `order_qr_codes.order_id` unik; `token_hash` unik.

### Additive Schema Decisions (wajib ADR)

PRD tidak mencantumkan beberapa kolom yang dibutuhkan FR/API. Tambahkan secara aditif dan dokumentasikan:

- `expenses`: `status` (`ACTIVE`, `CANCELLED`), `cancelled_at`, `cancelled_by`, `cancellation_reason` — untuk endpoint cancel.
- `order_qr_codes`: `token_ciphertext` — untuk mencetak ulang QR tanpa menyimpan token plaintext.
- `quality_checks`: `damage_report`, `stain_report`, `photo_paths text[]` — untuk FR-012.
- `quality_check_items`: `is_required_snapshot boolean` — agar perubahan template tidak mengubah QC historis.
- `idempotency_keys`: `key`, `user_id`, `endpoint`, `request_hash`, `response_body`, `expires_at` — untuk BR-015.
- `notifications`: index dedupe dan `updated_at` bila diperlukan; jangan tambah kolom tanpa ADR.

## Implementation Guidelines

### Migration

- Satu migration = satu perubahan logis; nama `YYYYMMDDHHMMSS_description.sql`.
- Urutan: extension -> tabel -> constraint -> index -> function -> trigger -> RLS -> seed role/permission.
- Migration tidak boleh bergantung pada data produksi tertentu.
- Jangan edit migration yang sudah diterapkan; buat migration baru.
- Sertakan komentar alasan untuk constraint/index non-obvious.
- Untuk kolom baru di tabel besar: tambah nullable/default aman, backfill, baru pasang NOT NULL.

### RPC Transaksional

- `create_order`, `recalculate_order`, `transition_order_status`, `cancel_order`, `create_payment`, `verify_payment`, `reverse_payment`, `record_inventory_transaction`, `complete_qc`, `generate_order_number`.
- Gunakan `SELECT ... FOR UPDATE` pada `orders`, `inventory_items`, `payments` saat mengubah saldo/status.
- Nomor pesanan: format default `LDR-YYYYMMDD-0001` berbasis tanggal `Asia/Jakarta`; gunakan advisory lock per tanggal atau counter table, lalu tetap andalkan UNIQUE untuk konflik.
- Nomor pembayaran: `PAY-YYYYMMDD-0001` dengan mekanisme serupa.
- RPC wajib memvalidasi transisi/role/ownership dan menulis history + audit dalam transaksi yang sama.
- `SECURITY DEFINER`: `set search_path = ''`, schema-qualify semua objek, revoke execute dari `public`, grant hanya ke `authenticated`/role yang tepat.

### Index Minimum

- `orders(order_number)` unique; `orders(customer_id, order_date desc)`; `orders(order_status, due_date)`; `orders(payment_status)`; `orders(order_date desc)`.
- `order_items(order_id)`; `order_items(service_id)`.
- `order_status_histories(order_id, changed_at)`.
- `payments(order_id)`, `payments(received_at)`, `payments(verification_status)`.
- `payment_reversals(payment_id)`.
- `inventory_transactions(inventory_item_id, created_at desc)`.
- `expenses(expense_date, category_id)`.
- `notifications(recipient_id, is_read, created_at desc)`.
- `audit_logs(entity_type, entity_id)`, `audit_logs(created_at desc)`, `audit_logs(user_id)`.
- Index pencarian pelanggan: `lower(name)`, `phone` (pertimbangkan `pg_trgm` jika volume besar).

### RLS

- Aktifkan RLS untuk semua tabel di schema `public` yang terekspos.
- Policy `select` berdasarkan role/permission dan kepemilikan data untuk pelanggan/notifikasi.
- `audit_logs`: hanya SELECT untuk OWNER; tidak ada INSERT/UPDATE/DELETE policy untuk role aplikasi biasa; tulis via RPC/trigger.
- `business_settings`: SELECT untuk user aktif sesuai kebutuhan; tulis hanya OWNER.
- Gunakan helper `private.has_permission(code)` yang `stable security definer set search_path = ''`.
- Uji policy dengan JWT role berbeda, bukan hanya service role.

### Seed

- Seed hanya untuk lokal/test: roles OWNER/ADMIN/OPERATOR, permissions, role_permissions, kategori pengeluaran default, kategori inventaris, template QC default, settings default.
- Jangan seed user produksi dengan password default; owner dibuat lewat prosedur aman.

## Business Rules

- BR-001 nomor unik; BR-002 snapshot harga; BR-003 berat aktual; BR-004 histori status; BR-005 referensi pembayaran; BR-006 gate QC; BR-007 alasan batal; BR-008 transaksi stok; BR-009 larangan hapus transaksi keuangan; BR-010 UTC; BR-012 histori harga; BR-015 anti-duplikasi.
- Stok tidak boleh negatif kecuali setting owner `inventory.allow_negative_stock=true`.
- Total pembayaran sah tidak boleh melebihi `orders.total_amount`.

## Security Considerations

- Jangan menyimpan password, token QR plaintext, atau data kartu di database aplikasi.
- `token_hash` untuk lookup; `token_ciphertext` terenkripsi dengan kunci server.
- Batasi akses `service_role`; jangan pernah memberi grant ke `anon`/`authenticated` untuk fungsi admin.
- Audit log append-only; cegah update/delete via policy dan revoke.
- Redaksi PII di `old_values`/`new_values` bila tidak perlu.

## Performance Considerations

- Gunakan `EXPLAIN (ANALYZE, BUFFERS)` untuk query dashboard/laporan.
- Partial index untuk data aktif, mis. `orders(due_date) where order_status not in ('COMPLETED','CANCELLED')`.
- Hindari index berlebihan pada tabel write-heavy.
- Dashboard gunakan aggregate view/RPC; jangan scan seluruh tabel di aplikasi.
- Vacuum/analyze dan monitoring ukuran tabel masuk runbook.

## Accessibility Considerations

Tidak berlaku langsung pada database. Pastikan data status/error yang dikembalikan dapat ditampilkan sebagai pesan aksesibel oleh UI.

## Anti-Patterns

- `float`/`double precision` untuk uang; `timestamp` tanpa timezone.
- `DELETE` pada payments, expenses, inventory_transactions, audit_logs, order_status_histories.
- Menyimpan harga layanan terkini di `order_items` tanpa snapshot.
- Mengedit `current_stock` langsung tanpa transaksi.
- `SECURITY DEFINER` tanpa `search_path` dan grant ketat.
- RLS hanya di frontend atau hanya di service.
- Migration yang mengubah/menghapus data tanpa backup dan rencana rollback.

## Required Workflow

1. Identifikasi entitas, invariant, dan query utama.
2. Rancang perubahan schema + constraint + index + RLS.
3. Tulis migration dan RPC; review bersama backend/security.
4. Uji dari database kosong, dari versi sebelumnya, dan rollback/forward-fix.
5. Regenerate tipe database dan update `docs/DATABASE.md`.
6. Jalankan test integritas, RLS, dan konkurensi.

## Testing Requirements

- Migration up/down (atau forward-fix) di Supabase lokal.
- Constraint: unique, check, FK, status invalid ditolak.
- RLS: anon, operator, admin, owner, inactive user.
- RPC: sukses, rollback saat error, dua request bersamaan, idempotency.
- Perhitungan saldo/stok/payment status dari data uji eksplisit.
- Index/explain untuk query dashboard dan list utama.

## Acceptance Criteria

- Semua tabel PRD + kolom aditif terdokumentasi ada.
- Constraint dan index minimum tersedia.
- RLS aktif dan teruji untuk setiap role.
- RPC atomik, aman konkurensi, dan menulis audit.
- Tidak ada data transaksi yang dapat dihapus dari aplikasi.
- Tipe database sinkron dengan migration.

## Deliverables

- File migration dan seed.
- RPC, policy RLS, index, trigger.
- Test database.
- Update `docs/DATABASE.md`, ADR, dan tipe generated.

## Definition of Done

- Migration lulus di CI dari nol dan dari versi sebelumnya.
- Test constraint/RLS/konkurensi lulus.
- Review `security-engineer` selesai.
- Rollback/forward-fix terdokumentasi.
- Tidak ada drift antara schema dan dokumentasi.

## Related Skills

`laundryos-architecture`, `laundryos-security`, `laundryos-performance`, `laundryos-order-pricing`, `laundryos-payments-finance`, `laundryos-inventory`, `laundryos-workflow`, `laundryos-quality-control`.
