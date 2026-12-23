---
name: laundryos-api
description: Standar API LaundryOS untuk Route Handler, Server Action, response envelope, validasi Zod, pagination, idempotency, error mapping, dan otorisasi.
---

# LaundryOS API

## Skill Name

`laundryos-api`

## Description

Skill ini menetapkan kontrak dan implementasi API internal LaundryOS di `/api/v1`, termasuk response envelope, validasi, pagination, filter, idempotency, error, rate limiting, dan aturan bahwa Route Handler/Server Action memanggil service layer yang sama.

## Purpose

Menghasilkan API yang konsisten, aman, dapat diprediksi, dan tidak menduplikasi aturan bisnis.

## Project Context

API internal untuk aplikasi web LaundryOS. Autentikasi memakai sesi Supabase. Semua endpoint internal memerlukan sesi aktif dan permission server. Endpoint publik tidak tersedia pada MVP.

## Scope and Responsibilities

Mencakup:

- Route Handler di `src/app/api/v1/**/route.ts`.
- Server Action untuk form yang sesuai.
- Validasi request/query/params, response envelope, status code.
- Pagination, sorting, filtering tanggal.
- Idempotency key dan rate limiting.
- Error mapping dan logging.

Tidak mencakup isi aturan domain; panggil service terkait.

## Core Principles

1. **Contract first** — request/response/error terdokumentasi di `docs/API.md`.
2. **Thin delivery** — tidak ada query database atau kalkulasi bisnis di route.
3. **Server authorization** — cek sesi dan permission sebelum service.
4. **Validate everything** — body, query, params, header idempotency.
5. **Idempotent writes** — pembayaran dan operasi sensitif tidak boleh duplikat.
6. **Consistent envelope** — sukses `{success,message,data,meta}`, gagal `{success:false,message,errors}`.
7. **No trust in client totals** — harga/total/status dihitung ulang server.

## Technical Standards

### Response

Sukses: `200/201` dengan `{ "success": true, "message": "...", "data": ..., "meta": ... }`.

Gagal: `{ "success": false, "message": "...", "errors": { "field": ["..."] } }`.

Status: `400` validasi, `401` belum login, `403` tidak berhak, `404` tidak ditemukan, `409` konflik/duplikat, `422` aturan bisnis, `429` rate limit, `500` error internal.

### Query List

- `page` default 1, `limit` default 20, maksimal 100.
- `sort` allowlist per endpoint, format `field:asc|desc`; default terdokumentasi.
- `search` di-escape dan dibatasi panjang; jangan interpolasi ke SQL.
- `start_date`/`end_date` format `YYYY-MM-DD`, ditafsirkan `Asia/Jakarta`, dikonversi ke rentang UTC half-open.
- Meta: `{ page, limit, total, total_pages }`.

### Idempotency

- Header `Idempotency-Key` wajib untuk `POST /orders/:id/payments`, `POST /payments/:id/reverse`, dan operasi tulis sensitif lain yang ditetapkan.
- Key unik per `user_id + endpoint`; simpan hash body + response; masa berlaku minimal 24 jam.
- Key sama + body sama -> kembalikan response awal tanpa membuat transaksi baru.
- Key sama + body berbeda -> `409`.
- Key kosong/tidak valid -> `400`.

### Error Mapping

- `AppError` -> status + message + field errors.
- Unique violation -> `409` dengan pesan domain.
- Check constraint -> `422`.
- Jangan kembalikan stack trace, SQL, nama constraint internal, atau detail Supabase mentah.

## Implementation Guidelines

- Route Handler wajib: `getAuthContext()` -> `requirePermission()` -> `schema.parse()` -> `service()` -> `ok()/fail()`.
- Server Action wajib memanggil service yang sama dan mengembalikan state error yang bisa dipetakan ke field.
- Jangan membuat endpoint hanya untuk membungkus satu query sederhana jika Server Component dapat memanggil service langsung.
- Endpoint tambahan yang dibutuhkan FR tetapi tidak tercantum di PRD §9 wajib didokumentasikan di `docs/API.md`: `/settings`, `/inventory/categories`, `/inventory/suppliers`, `/notifications`, `/audit-logs`, `/qc/templates` (POST/PATCH), `/orders/:id/qr/rotate`.
- Tidak ada mutasi via `GET`.
- Content-Type JSON untuk mutasi; tolak form lintas-origin.

## Business Rules

- Endpoint pembayaran: `amount` integer > 0; total bayar tidak boleh melebihi tagihan; status dihitung server.
- Endpoint order: total dihitung server dari item + berat aktual + diskon + biaya tambahan.
- Endpoint workflow: transisi dan QC gate divalidasi service/RPC.
- Endpoint laporan: periode dan filter wajib sama dengan data yang diekspor.
- Endpoint QR: token tidak dikembalikan di list/detail order biasa; hanya lewat endpoint QR berizin.

## Security Considerations

- Cek sesi dan permission di setiap handler; `401` vs `403` tidak membocorkan data.
- Rate limit: login (Supabase), payment, QR resolve, export, upload, AI. Gunakan limiter server-side; jangan andalkan client.
- Jangan menerima `role`, `permissions`, `user_id`, `total_amount`, `payment_status` dari body sebagai fakta.
- Validasi ukuran body; tolak payload besar tak perlu.
- Log request ID, status, durasi; jangan log token, password, nomor referensi sensitif, atau PII lengkap.
- CORS tidak diaktifkan terbuka; API untuk origin aplikasi sendiri.

## Performance Considerations

- Pilih field yang dikembalikan; jangan kirim row mentah dengan kolom sensitif.
- Pagination wajib untuk list; `count` hanya jika diperlukan.
- Gunakan `Promise.all` hanya untuk query independen yang aman.
- Hindari over-fetch relasi; bentuk DTO sesuai kebutuhan UI.
- Response export streaming/attachment untuk data besar.

## Accessibility Considerations

Error API harus menyediakan pesan yang dapat dibaca manusia dan dipetakan ke field form. Jangan hanya mengembalikan kode numerik.

## Anti-Patterns

- Business logic di route handler atau server action.
- `GET` yang mengubah data.
- Endpoint mengembalikan `200` untuk error.
- Menerima total/harga dari client.
- Idempotency hanya di client.
- Pagination tanpa batas `limit`.
- Query string diinterpolasi ke SQL.
- Semua endpoint mengembalikan `select('*')`.

## Required Workflow

1. Definisikan kontrak endpoint: method, path, auth, permission, input, output, error, idempotency.
2. Tulis schema Zod dan tipe response.
3. Implementasi service terlebih dahulu; route/action hanya memanggil service.
4. Tambahkan rate limit/idempotency bila sensitif.
5. Tulis integration test dan update `docs/API.md`.
6. Review keamanan dan konsistensi envelope.

## Testing Requirements

- Test validasi: body/query/params invalid -> 400 dengan errors.
- Test auth: tanpa sesi 401, role salah 403, resource milik orang lain 404/403.
- Test pagination/filter/sort dan batas limit.
- Test idempotency: request duplikat, body berbeda, key kedaluwarsa.
- Test error mapping constraint.
- Test kontrak response envelope.

## Acceptance Criteria

- Semua endpoint di PRD §9 dan ekstensi terdokumentasi berfungsi.
- Tidak ada route handler yang mengakses database langsung tanpa service.
- Response sukses/gagal konsisten.
- Permission server teruji untuk OWNER/ADMIN/OPERATOR/inactive.
- Pembayaran duplikat tidak membuat transaksi ganda.
- Dokumentasi API sinkron.

## Deliverables

- Route handler/server action tipis.
- Schema validasi dan DTO.
- Test integration.
- Update `docs/API.md`, `docs/CHANGELOG.md`.

## Definition of Done

- Kontrak endpoint sesuai dokumen.
- Validasi, otorisasi, idempotency, rate limit, dan error mapping terbukti.
- Test lulus di CI.
- Review `security-engineer` selesai untuk endpoint sensitif.
- Tidak ada duplikasi business logic.

## Related Skills

`laundryos-architecture`, `laundryos-auth-rbac`, `laundryos-security`, `laundryos-order-pricing`, `laundryos-payments-finance`, `laundryos-workflow`, `laundryos-testing`.
