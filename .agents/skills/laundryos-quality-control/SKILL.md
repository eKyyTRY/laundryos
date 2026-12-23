---
name: laundryos-quality-control
description: Aturan Quality Control LaundryOS untuk template checklist, inspeksi QC, required items, bukti foto, damage/stain report, dan gate kelulusan sebelum pesanan siap diambil.
---

# LaundryOS Quality Control

## Skill Name

`laundryos-quality-control`

## Description

Skill ini mengatur template checklist QC, pelaksanaan inspeksi per pesanan, snapshot item checklist, validasi item wajib, catatan kerusakan/noda, dokumentasi foto, dan aturan kelulusan yang menjadi gate workflow.

## Purpose

Memastikan pesanan benar-benar lolos pemeriksaan kualitas sebelum dipaketkan dan siap diambil, dengan bukti yang dapat diaudit.

## Project Context

QC dilakukan pada tahap `QUALITY_CONTROL`. Checklist default: jumlah pakaian sesuai, bersih, kering, disetrika bila termasuk layanan, tidak tertukar, pengemasan selesai. OWNER dapat menyesuaikan checklist. OWNER/ADMIN/OPERATOR dapat melakukan QC (`qc.perform`).

## Scope and Responsibilities

Mencakup:

- Template QC dan item checklist (owner).
- Membuat/melengkapi inspeksi QC per order.
- Snapshot label + required flag.
- Validasi required items.
- Catatan, damage/stain report, foto.
- Gate `PASSED` untuk transisi workflow.
- Audit dan riwayat inspeksi.

Tidak mencakup transisi status itu sendiri (lihat `laundryos-workflow`).

## Core Principles

1. **Required means required** — semua item `is_required_snapshot=true` wajib `is_passed=true`.
2. **Snapshot checklist** — perubahan template tidak mengubah QC historis.
3. **One QC per order** — `quality_checks.order_id` unik; re-inspeksi memperbarui record dengan audit.
4. **Evidence over assertion** — foto dan catatan tersimpan private, dapat diaudit.
5. **Fail blocks flow** — QC `FAILED` atau belum lengkap memblokir PACKAGING/READY_FOR_PICKUP.
6. **Server validates** — kelulusan dihitung server dari item, bukan flag dari client.
7. **No deletion** — QC yang sudah selesai tidak dihapus; koreksi lewat re-inspeksi beralasan.

## Technical Standards

### Schema Additions (ADR)

- `quality_checks`: `damage_report text`, `stain_report text`, `photo_paths text[] not null default '{}'`.
- `quality_check_items`: `is_required_snapshot boolean not null default false`.
- `status`: `DRAFT`, `PASSED`, `FAILED`.
- `inspected_at` diisi saat complete; `inspector_id` diisi user yang membuat/menyelesaikan (gunakan user yang complete untuk sign-off final, atau catat keduanya di audit).

### Template

- `qc_templates`: name, service_id nullable (null = default semua layanan), is_active.
- `qc_template_items`: label, is_required, sort_order.
- Default template di-seed dengan 6 checklist PRD; item "Pesanan sudah disetrika jika termasuk layanan" tetap required atau mengikuti kebijakan owner (default required).
- Hanya OWNER (`settings.manage` atau `qc.manage`) yang dapat membuat/mengubah template; ADMIN/OPERATOR hanya melihat.
- Template yang sudah dipakai QC tidak dihapus; nonaktifkan.

### Inspection Flow

1. `POST /orders/:id/qc`: buat `quality_checks` status `DRAFT` dengan snapshot item dari template aktif (service-specific jika ada, fallback default), `label_snapshot`, `is_required_snapshot=false` untuk item belum dinilai? **Keputusan:** `is_passed` nullable? Schema PRD `is_passed BOOLEAN`; untuk draft yang belum dinilai, gunakan `NULL` (ubah kolom menjadi nullable) atau simpan `false`. **Keputusan:** `is_passed BOOLEAN NULL` — `NULL` = belum dinilai, `true` lulus, `false` gagal. Wajib ADR.
2. `PATCH /qc/:id`: isi `is_passed`, `notes`, `damage_report`, `stain_report`, `photo_paths` (path storage tervalidasi), `notes`.
3. `POST /qc/:id/complete`: validasi semua required item `is_passed = true`; jika ya -> `PASSED`, `inspected_at=now()`; jika ada required `false`/`NULL` -> `FAILED`, `inspected_at=now()`. Server menghitung; client tidak mengirim status.
4. Jika `FAILED`, order tetap di `QUALITY_CONTROL`; operator memperbaiki lalu re-inspeksi (update + complete ulang).
5. Setelah `PASSED`, perubahan item hanya OWNER/ADMIN dengan alasan + audit; jika berubah menjadi gagal, gate workflow mencabut kelulusan.

### Photos

- Bucket private `qc-photos`; path `orders/{orderId}/qc/{uuid}.{ext}`.
- Validasi MIME `image/jpeg|png|webp`, ukuran maks 5 MB per file, maks 5 file per QC (atau sesuai setting).
- Upload via server action/route; simpan path, bukan URL publik; tampilkan via signed URL.
- Hapus file hanya jika QC dihapus (tidak terjadi) atau owner beralasan; audit.

## Implementation Guidelines

- RPC `complete_qc` memeriksa status order (`QUALITY_CONTROL` atau koreksi owner), item required, menulis status + inspected_at + audit + notifikasi.
- Gate workflow membaca `quality_checks.status='PASSED'` dan memastikan tidak ada required item gagal.
- `GET /qc/templates` untuk semua user internal; `POST/PATCH /qc/templates` OWNER.
- `GET /orders/:id/qc` mengembalikan QC + item + foto signed URL.
- Jika order belum punya QC saat transisi `QUALITY_CONTROL -> PACKAGING`, tolak dengan pesan "Lengkapi Quality Control terlebih dahulu."
- Jika template default berubah, QC lama tetap memakai snapshot.

## Business Rules

- FR-012, AC-008, BR-006.
- QC wajib `PASSED` sebelum `PACKAGING`, `READY_FOR_PICKUP`, dan `COMPLETED`.
- Required item gagal/belum dinilai -> `FAILED` dan gate tertutup.
- Checklist dapat disesuaikan OWNER.
- Inspector dan timestamp tercatat.
- QC tidak dapat dihapus.

## Security Considerations

- Semua role internal boleh melihat QC; hanya `qc.perform` yang boleh mengubah.
- Hanya OWNER yang mengubah template.
- Foto private, signed URL jangka pendek; validasi MIME/magic bytes, ukuran, path; cegah path traversal.
- Jangan menerima `status`/`inspector_id` dari client.
- Audit perubahan setelah PASSED dan akses foto.

## Performance Considerations

- Index `quality_checks(order_id)` unique, `quality_check_items(quality_check_id)`.
- Signed URL dibuat on-demand; jangan embed semua foto di list.
- Template query di-cache per request; jangan query per item.
- Complete QC dalam satu RPC.

## Accessibility Considerations

Checklist menggunakan checkbox/radio dengan label, status "Lulus/Gagal/Belum dinilai" tersedia sebagai teks, bukan warna saja. Upload foto dapat dioperasikan keyboard; error file jelas. Ringkasan gate diumumkan.

## Anti-Patterns

- Menganggap `PASSED` dari body request.
- Menghitung required hanya di frontend.
- Menghapus QC atau foto untuk mengulang inspeksi.
- Mengubah template dan mengubah QC historis.
- Bucket foto public.
- Melewati QC untuk `READY_FOR_PICKUP`.
- `is_passed=false` untuk item belum dinilai tanpa membedakan dari gagal.

## Required Workflow

1. Seed template default + item.
2. Implementasi snapshot QC + validasi required.
3. Implementasi complete RPC + gate workflow.
4. Implementasi upload foto private + signed URL.
5. Test AC-008, re-inspeksi, snapshot, akses.
6. Update `docs/DATABASE.md`, `docs/API.md`, changelog.

## Testing Requirements

- Unit: required semua lulus -> PASSED; satu gagal/NULL -> FAILED.
- Integration: complete menulis status, inspected_at, audit, notifikasi.
- Integration: transisi ke PACKAGING/READY_FOR_PICKUP ditolak jika QC belum/tidak lulus.
- Integration: perubahan template tidak mengubah QC lama.
- Security: upload MIME palsu/oversize ditolak; foto tidak dapat diakses tanpa izin.
- Re-inspeksi setelah FAILED berfungsi dan tercatat.

## Acceptance Criteria

- AC-008 terpenuhi.
- Required item benar-benar menjadi gate.
- Snapshot checklist dan required flag tersimpan.
- Foto private dan tervalidasi.
- Audit dan inspector/timestamp lengkap.
- Template dapat dikelola OWNER.

## Deliverables

- Schema additions, template seed, RPC, service, endpoint, UI QC.
- Storage policy dan test.
- Update dokumentasi.

## Definition of Done

- Test gate, snapshot, upload, dan otorisasi lulus.
- Review `security-engineer` untuk upload selesai.
- UI QC dapat digunakan di mobile.
- Dokumen dan changelog diperbarui.

## Related Skills

`laundryos-workflow`, `laundryos-database`, `laundryos-api`, `laundryos-security`, `laundryos-frontend-architecture`.
