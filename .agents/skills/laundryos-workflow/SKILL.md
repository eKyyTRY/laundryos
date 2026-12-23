---
name: laundryos-workflow
description: State machine workflow laundry LaundryOS untuk transisi status berurutan, gate Quality Control, pembatalan, koreksi owner, riwayat status, dan antrean operator.
---

# LaundryOS Workflow

## Skill Name

`laundryos-workflow`

## Description

Skill ini mengatur mesin status operasional LaundryOS dari `RECEIVED` sampai `COMPLETED`, termasuk validasi transisi, gate QC, pembatalan, koreksi owner, pencatatan riwayat, dan antrean kerja operator.

## Purpose

Memastikan pakaian bergerak melalui tahapan yang benar, dapat dilacak siapa dan kapan mengubahnya, serta tidak dapat melompati Quality Control.

## Project Context

Workflow utama: `RECEIVED -> SORTING -> WASHING -> DRYING -> IRONING -> QUALITY_CONTROL -> PACKAGING -> READY_FOR_PICKUP -> COMPLETED`. Status tambahan `CANCELLED`. OWNER, ADMIN, OPERATOR dapat memperbarui tahapan; koreksi status hanya OWNER.

## Scope and Responsibilities

Mencakup:

- Definisi state dan transisi yang diizinkan.
- Validasi transisi + permission + gate QC.
- Update `orders.order_status` + insert `order_status_histories` + audit + notifikasi.
- Cancel dan owner correction.
- Antrean operator, overdue, due soon.
- Konkurensi dan idempotensi transisi.

Tidak mencakup isi checklist QC (`laundryos-quality-control`) atau detail pembayaran.

## Core Principles

1. **Explicit state machine** — hanya transisi yang terdaftar yang valid.
2. **Sequential normal flow** — user biasa hanya boleh maju satu tahap.
3. **QC gate is absolute** — tidak ada jalan ke PACKAGING/READY_FOR_PICKUP tanpa QC `PASSED`.
4. **History is append-only** — setiap perubahan menulis old/new/actor/time/notes.
5. **Owner correction is audited** — boleh koreksi, wajib alasan, tidak menghapus history.
6. **Concurrency safe** — lock order sebelum transisi; dua request bersamaan hanya satu yang menang.
7. **Operational notifications** — event penting memberi notifikasi ke penerima yang tepat.

## Technical Standards

### State Machine

| Dari | Ke (normal) | Catatan |
|---|---|---|
| `RECEIVED` | `SORTING`, `CANCELLED` | `PER_KG` wajib punya `actual_weight` sebelum keluar RECEIVED |
| `SORTING` | `WASHING`, `CANCELLED` | |
| `WASHING` | `DRYING`, `CANCELLED` | |
| `DRYING` | `IRONING`, `CANCELLED` | |
| `IRONING` | `QUALITY_CONTROL`, `CANCELLED` | |
| `QUALITY_CONTROL` | `PACKAGING`, `CANCELLED` | Hanya jika QC `PASSED` |
| `PACKAGING` | `READY_FOR_PICKUP`, `CANCELLED` | Hanya jika QC `PASSED` |
| `READY_FOR_PICKUP` | `COMPLETED`, `CANCELLED` | Cancel hanya OWNER/ADMIN dengan alasan |
| `COMPLETED` | — | Terminal; koreksi hanya OWNER override |
| `CANCELLED` | — | Terminal; reopen hanya OWNER override beralasan |

### Owner Override

- OWNER dapat melakukan koreksi ke status non-terminal atau terminal dengan `override: true` + `reason` wajib.
- Override tidak boleh melanggar gate QC untuk `PACKAGING`, `READY_FOR_PICKUP`, dan `COMPLETED`; jika QC belum/tidak lulus, transisi ditolak.
- Override mundur dari `PACKAGING`/`READY_FOR_PICKUP` ke `QUALITY_CONTROL` diperbolehkan untuk re-inspeksi; QC harus diulang.
- Override dari `COMPLETED` atau `CANCELLED` wajib alasan, audit old/new, dan tidak menghapus history.
- Reopen order `CANCELLED` tidak otomatis memulihkan pembayaran yang sudah direfund.

### Data yang Ditulis

`order_status_histories`: `order_id`, `previous_status`, `new_status`, `changed_by`, `notes`, `changed_at` (UTC). Audit `action = 'order.status.transition'` atau `'order.status.correct'`.

## Implementation Guidelines

- RPC `transition_order_status(p_order_id, p_new_status, p_notes, p_override, p_reason)`:
  1. `SELECT ... FOR UPDATE` order.
  2. Cek permission (`workflow.transition`; override butuh `workflow.correct`).
  3. Cek status saat ini dan transisi.
  4. Jika target `PACKAGING`/`READY_FOR_PICKUP`/`COMPLETED`, cek `quality_checks.status='PASSED'` dan tidak ada required item gagal.
  5. Untuk `RECEIVED -> SORTING`, cek item `PER_KG` memiliki `actual_weight`.
  6. Update status, insert history, audit, notification.
- `cancel_order`: ADMIN/OWNER, alasan wajib (min 5 karakter setelah trim), status non-terminal; set `cancellation_reason`, `cancelled_at`, history, audit.
- Endpoint: `POST /orders/:id/workflow/transition` dengan body `{ new_status, notes?, override?, reason? }`.
- Idempotensi: jika request mengulang transisi yang sama dan order sudah di status target, kembalikan `409`/status terkini; jangan menulis history ganda. Bila perlu, gunakan Idempotency-Key.
- Antrean operator: `GET /operations/queue` mengembalikan order aktif yang perlu dikerjakan, dikelompokkan per tahap, diurutkan due date; operator melihat field terbatas.
- Overdue: `due_date < now()` dan status bukan `COMPLETED`/`CANCELLED`; due soon: `due_date` dalam `notifications.due_soon_hours` (default 24 jam).

## Business Rules

- BR-004 semua perubahan status tercatat.
- BR-006 QC wajib lolos sebelum READY_FOR_PICKUP; implementasi memperluas gate ke PACKAGING dan COMPLETED.
- BR-007 pembatalan wajib alasan.
- BR-013 order selesai hanya dikoreksi lewat mekanisme khusus owner + audit.
- AC-004 transisi valid memperbarui status, history, aktor, waktu; transisi invalid ditolak.
- AC-008 QC gagal/incomplete memblokir transisi.

## Security Considerations

- Permission dicek di server; operator tidak bisa cancel/override.
- Jangan menerima `changed_by` dari body; gunakan sesi.
- Lock baris mencegah race condition dua operator.
- Notes dibatasi panjang dan dirender sebagai teks (cegah XSS).
- Audit override tidak boleh dihapus.

## Performance Considerations

- Index `orders(order_status, due_date)` dan `order_status_histories(order_id, changed_at)`.
- Query antrean memakai filter status + due date, bukan scan semua order.
- Notifikasi dibuat dalam transaksi yang sama atau outbox; hindari pengiriman ganda.
- Riwayat workflow dipaginasi untuk order dengan banyak event.

## Accessibility Considerations

Tombol transisi harus jelas, status badge tidak mengandalkan warna saja (ada teks), dan perubahan status diumumkan ke screen reader. Konfirmasi cancel/override wajib dapat dioperasikan keyboard.

## Anti-Patterns

- Lompat status langsung ke `COMPLETED`.
- `READY_FOR_PICKUP` tanpa QC `PASSED`.
- Update status tanpa history.
- Cancel tanpa alasan.
- Override tanpa audit/alasan.
- Mengandalkan pengecekan status di frontend.
- Dua request transisi bersamaan tanpa lock.

## Required Workflow

1. Definisikan status asal/tujuan dan permission.
2. Implementasi state machine di service/RPC.
3. Tambahkan gate QC, berat aktual, dan cancel.
4. Tambahkan history, audit, notifikasi.
5. Tulis unit/integration test transisi dan konkurensi.
6. Update dokumen workflow/API.

## Testing Requirements

- Unit: setiap pasangan transisi valid/invalid.
- Unit: gate QC untuk PACKAGING, READY_FOR_PICKUP, COMPLETED.
- Unit: cancel wajib alasan; operator ditolak.
- Integration: transisi menulis status, history, audit, notifikasi atomik.
- Integration: dua transisi bersamaan hanya satu berhasil.
- Integration: owner override beralasan; override tanpa alasan ditolak.
- Test `RECEIVED -> SORTING` tanpa actual_weight untuk order kiloan ditolak.

## Acceptance Criteria

- AC-004 dan AC-008 terpenuhi.
- Semua transisi invalid ditolak dengan error jelas.
- History selalu lengkap (old, new, actor, timestamp, notes).
- Gate QC tidak dapat dilewati oleh role mana pun.
- Cancel dan override sesuai aturan.
- Antrean operator dan overdue akurat.

## Deliverables

- State machine + RPC/service.
- Endpoint workflow, queue, overdue.
- Test dan dokumentasi.

## Definition of Done

- Test transisi, gate, konkurensi, audit lulus.
- Tidak ada jalur status di luar service.
- UI hanya menampilkan aksi yang diizinkan, tetapi server tetap menolak yang tidak sah.
- Dokumen dan changelog diperbarui.

## Related Skills

`laundryos-order-pricing`, `laundryos-quality-control`, `laundryos-notifications-audit`, `laundryos-database`, `laundryos-api`, `laundryos-testing`.
