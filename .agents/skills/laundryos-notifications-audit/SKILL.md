---
name: laundryos-notifications-audit
description: Standar notifikasi internal dan audit log LaundryOS untuk event penting, penerima, deduplikasi, read status, audit append-only, redaksi data, dan penelusuran aktivitas.
---

# LaundryOS Notifications & Audit

## Skill Name

`laundryos-notifications-audit`

## Description

Skill ini mengatur notifikasi internal (pesanan baru, deadline, terlambat, siap diambil, stok minimum, belum lunas, aktivitas penting) dan audit log untuk semua operasi penting.

## Purpose

Memastikan informasi operasional sampai ke orang yang tepat tanpa spam, dan setiap perubahan penting dapat ditelusuri siapa, kapan, apa, dan dari nilai apa ke nilai apa.

## Project Context

Notifikasi bersifat internal, tersimpan di `notifications`, ditujukan ke `profiles`. Audit log tersimpan di `audit_logs` dan tidak dapat diubah/dihapus oleh user aplikasi. Tidak ada email/WhatsApp pada MVP.

## Scope and Responsibilities

Mencakup:

- Tipe notifikasi, penerima, konten, entity reference.
- Pembuatan notifikasi dari event bisnis dan scheduled job.
- Deduplikasi dan read status.
- Audit log: action, entity, old/new values, IP, timestamp.
- Redaksi data sensitif.
- Halaman notifikasi dan audit (OWNER).

Tidak mencakup pengiriman eksternal (future).

## Core Principles

1. **Actionable, not noisy** — notifikasi harus terkait aksi/risiko nyata.
2. **Recipient-aware** — hanya user aktif dengan permission relevan.
3. **Idempotent event** — event yang sama tidak menghasilkan notifikasi ganda.
4. **Audit append-only** — tidak ada update/delete.
5. **Same transaction** — audit ditulis bersama perubahan bisnis.
6. **Redacted** — jangan simpan password, token, atau PII berlebih di audit.
7. **Traceable** — entity_type + entity_id dapat ditelusuri.

## Technical Standards

### Notification Types

| Type | Trigger | Penerima |
|---|---|---|
| `ORDER_NEW` | Order dibuat | OWNER, ADMIN |
| `ORDER_DUE_SOON` | `due_date` dalam `due_soon_hours` dan belum selesai | ADMIN, OPERATOR |
| `ORDER_OVERDUE` | `due_date < now()` dan belum selesai | OWNER, ADMIN, OPERATOR |
| `ORDER_READY` | Transisi ke `READY_FOR_PICKUP` | ADMIN (dan OWNER) |
| `STOCK_LOW` | `current_stock <= minimum_stock` | OWNER |
| `PAYMENT_UNPAID` | Order selesai/batas waktu belum lunas | ADMIN, OWNER |
| `PAYMENT_PENDING` | Pembayaran digital dibuat | OWNER, ADMIN |
| `ORDER_CANCELLED` | Order dibatalkan | OWNER, ADMIN |
| `IMPORTANT_ACTIVITY` | Koreksi owner, reversal, perubahan role/settings | OWNER (dan admin terkait) |

- Field: `recipient_id`, `type`, `title`, `message`, `entity_type`, `entity_id`, `is_read`, `created_at`.
- Bahasa Indonesia, singkat, sesuai `WRITING_STYLE_GUIDE.md`; sertakan nomor pesanan dan tindakan.
- `is_read=false` default; user hanya dapat menandai notifikasinya sendiri.
- Index `notifications(recipient_id, is_read, created_at desc)`.

### Deduplikasi

- Event langsung (order baru, ready, cancel): satu notifikasi per event per penerima.
- Scheduled (due soon, overdue, stock low, unpaid): cek notifikasi belum dibaca dengan `recipient_id + type + entity_type + entity_id` dalam jendela dedupe (mis. 24 jam) sebelum insert.
- Job deadline dijalankan terjadwal (cron route dengan `CRON_SECRET`) dan idempotent; tidak bergantung pada user membuka dashboard.

### Audit Log

- Field: `user_id`, `action`, `entity_type`, `entity_id`, `old_values`, `new_values`, `ip_address`, `created_at`.
- Format action: `<entity>.<verb>` mis. `order.created`, `order.status.transition`, `order.status.correct`, `order.cancelled`, `payment.created`, `payment.verified`, `payment.reversed`, `expense.cancelled`, `inventory.transaction`, `qc.completed`, `service.price.changed`, `employee.created`, `employee.role.changed`, `employee.status.changed`, `settings.updated`, `qr.rotated`, `qr.revoked`, `report.exported`.
- Tulis melalui RPC/service dalam transaksi yang sama; IP diambil dari request server (header proxy tepercaya), bukan body.
- `old_values`/`new_values` JSONB: hanya field berubah untuk update; redaksi field sensitif (`token`, `password`, `reference_number` parsial, telepon/email bila tidak perlu).
- `audit_logs` tidak memiliki policy INSERT/UPDATE/DELETE untuk `authenticated`; insert via RPC/trigger `SECURITY DEFINER`; SELECT hanya OWNER (`audit.view`).
- Retensi minimal 1 tahun (atau sesuai kebijakan); arsipkan, jangan hapus sembarangan.

## Implementation Guidelines

- Helper `writeAudit(client, ctx, { action, entityType, entityId, oldValues, newValues })` dipanggil di RPC/service; jangan audit di UI.
- Untuk notifikasi dalam transaksi: insert setelah perubahan status berhasil; jika gagal, transaksi rollback.
- Untuk job terjadwal: RPC `generate_due_notifications(p_now)` yang mengembalikan jumlah notifikasi dibuat; aman dipanggil berulang.
- Endpoint ekstensi terdokumentasi:
  - `GET /notifications?unread=true&page=...`
  - `PATCH /notifications/:id/read`
  - `POST /notifications/read-all`
  - `GET /audit-logs` (OWNER, filter entity/action/user/tanggal, pagination)
- Notifikasi realtime (Supabase Realtime) opsional; jika dipakai, filter per `recipient_id` dan RLS aktif.

## Business Rules

- FR-014 dan AC-012.
- Notifikasi hanya untuk penerima yang berhak; operator tidak menerima notifikasi finansial.
- Audit log tidak dapat diedit/dihapus user aplikasi.
- Perubahan penting wajib audit: order, status, cancel, payment, reversal, expense, inventory, QC, service price, employee, settings, QR, export.
- Notifikasi lama tidak menghapus riwayat; read status hanya berubah.

## Security Considerations

- RLS notifikasi: user hanya SELECT/UPDATE notifikasinya sendiri; tidak bisa membuat notifikasi untuk orang lain dari client.
- Audit SELECT hanya OWNER; tidak ada jalur update/delete.
- Jangan menyimpan token/password/secret di audit; redaksi PII.
- Job cron dilindungi `CRON_SECRET` dan rate limit; tidak dapat dipanggil publik.
- Notifikasi tidak boleh membocorkan data finansial ke operator.

## Performance Considerations

- Index notifikasi dan audit seperti di `laundryos-database`.
- Job dedupe memakai query terindex; batch insert notifikasi.
- Halaman notifikasi paginated; `unread_count` via count/index.
- Audit log besar: filter wajib (tanggal/entity) dan pagination; pertimbangkan partisi bulanan di masa depan.

## Accessibility Considerations

Notifikasi ditampilkan sebagai teks yang dapat dibaca screen reader, tidak hanya ikon/warna. `aria-live="polite"` untuk toast baru. Status belum dibaca memiliki indikator teks/aria, bukan hanya titik warna.

## Anti-Patterns

- Notifikasi spam setiap kali dashboard dibuka.
- Notifikasi dikirim ke semua user tanpa filter role.
- Audit ditulis di frontend atau setelah response tanpa transaksi.
- Audit berisi token/password/PII lengkap.
- User dapat menghapus/mengedit audit.
- Job deadline tanpa dedupe.
- Notifikasi realtime tanpa RLS.

## Required Workflow

1. Daftarkan tipe notifikasi + penerima + template.
2. Implementasi helper audit dan panggil di semua operasi penting.
3. Implementasi notifikasi event + job terjadwal.
4. Implementasi endpoint baca/read dan audit OWNER.
5. Test AC-012, dedupe, RLS, redaksi.
6. Update `docs/SECURITY.md`, `docs/API.md`, changelog.

## Testing Requirements

- Integration: setiap operasi penting menghasilkan audit dengan actor/entity/old/new.
- Integration: notifikasi dibuat untuk penerima benar; operator tidak menerima finansial.
- Integration: job due/overdue/stock dijalankan dua kali -> tidak duplikat.
- Security: user tidak dapat membaca notifikasi orang lain; audit tidak dapat diubah/dihapus.
- Unit: format pesan, dedupe key.
- E2E: notifikasi muncul dan dapat ditandai dibaca.

## Acceptance Criteria

- AC-012 terpenuhi.
- Semua event di tabel notifikasi berfungsi.
- Audit append-only dan lengkap.
- Deduplikasi bekerja.
- RLS notifikasi/audit teruji.
- Tidak ada data sensitif di audit.

## Deliverables

- Helper audit, service/notifikasi, job, endpoint, halaman.
- RLS policy dan test.
- Dokumentasi.

## Definition of Done

- Test audit, notifikasi, RLS, dedupe lulus.
- Review `security-engineer` selesai.
- Audit tidak dapat diubah dari aplikasi.
- Dokumen dan changelog diperbarui.

## Related Skills

`laundryos-database`, `laundryos-security`, `laundryos-workflow`, `laundryos-payments-finance`, `laundryos-inventory`, `laundryos-administration`.
