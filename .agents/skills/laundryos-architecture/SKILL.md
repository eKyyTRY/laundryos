---
name: laundryos-architecture
description: Panduan arsitektur modular LaundryOS untuk batas modul, service layer, repository, RPC transaksional, error handling, dan orkestrasi Route Handler/Server Action.
---

# LaundryOS Architecture

## Skill Name

`laundryos-architecture`

## Description

Skill ini menetapkan arsitektur aplikasi LaundryOS: pembagian modul, arah dependency, service layer, repository, transaksi PostgreSQL, penanganan error, dan aturan integrasi antara UI, Route Handler, Server Action, dan database.

## Purpose

Menjaga agar seluruh fitur dibangun dengan pola yang sama, aman, mudah diuji, dan tidak menduplikasi aturan bisnis. Skill ini menjadi rujukan utama `system-architect` dan semua engineer.

## Project Context

LaundryOS adalah aplikasi single-business, single-outlet berbasis Next.js App Router + TypeScript + Supabase/PostgreSQL. Aturan harga, pembayaran, stok, workflow, QC, dan audit wajib berada di server. Operasi multi-tabel harus atomik. Stack tidak boleh diganti tanpa ADR.

## Scope and Responsibilities

Mencakup:

- Struktur folder `src/app`, `src/features`, `src/components`, `src/services`, `src/repositories`, `src/lib`, `src/types`.
- Dependency rule dan ownership modul.
- Kontrak service, repository, Route Handler, Server Action, dan RPC.
- Pola error, logging, audit, dan transaksi.
- Feature flag dan konfigurasi bisnis.

Tidak mencakup detail UI visual, copy, atau isi schema per tabel; gunakan skill terkait.

## Core Principles

1. **Server is the source of truth** — total, harga, diskon, status bayar, stok, role, dan transisi workflow dihitung/diperiksa server.
2. **One rule, one place** — Route Handler dan Server Action memanggil service yang sama.
3. **Thin delivery layer** — route/action hanya parsing, auth context, validasi, pemanggilan service, dan mapping response.
4. **Transactional by default** — operasi multi-tabel memakai RPC PostgreSQL dalam satu transaksi.
5. **Explicit dependencies** — `app -> features -> services -> repositories -> lib/supabase`; tidak ada import melingkar.
6. **Typed boundaries** — TypeScript strict, tipe database generated, validasi Zod di boundary.
7. **Observable and auditable** — error terstruktur, audit log untuk operasi penting, log tanpa PII/secret.
8. **Proportional scalability** — modular monolith; jangan menambah microservice/infrastruktur tanpa alasan nyata.

## Technical Standards

- Next.js App Router; Server Component default, Client Component hanya untuk interaksi.
- TypeScript `strict: true`; `any` dilarang kecuali terdokumentasi.
- Validasi input: Zod di server; schema dipakai bersama form dan API.
- Supabase client:
  - `lib/supabase/client.ts` — browser, anon key.
  - `lib/supabase/server.ts` — server, cookie session, anon key.
  - `lib/supabase/admin.ts` — service role, `import 'server-only'`, hanya setelah otorisasi.
- Operasi atomik: PostgreSQL function/RPC via `supabase.rpc()`; RPC memakai `search_path = ''`, grant terbatas, dan memeriksa `auth.uid()`/permission bila `SECURITY DEFINER`.
- Error: `AppError` dengan `code`, `httpStatus`, `message`, `fieldErrors?`; error database dipetakan ke domain error, bukan dibocorkan.
- Logging: structured log (`requestId`, `userId`, `action`, `entity`, `durationMs`), tanpa token, password, PII lengkap, atau isi pembayaran sensitif.
- Audit: tulis di transaksi yang sama dengan perubahan; simpan `old_values`/`new_values` yang sudah diredaksi.
- Time: simpan UTC (`TIMESTAMPTZ`), konversi batas hari `Asia/Jakarta` di service.
- Money: `BIGINT` rupiah; gunakan integer arithmetic atau decimal library, bukan float.

## Implementation Guidelines

### Struktur Modul

```text
src/
├── app/                 # route, layout, page, route handler
├── features/<domain>/   # UI domain, form, hooks, server action
├── components/          # UI reusable lintas domain
├── services/            # business logic + orkestrasi + otorisasi
├── repositories/        # query/data access
├── lib/                 # supabase, auth, permissions, validations, utils, constants
└── types/               # database.types, api.types, domain.types
```

### Alur Request

```text
UI / API Client
  -> Route Handler | Server Action
  -> auth context + permission check + Zod validation
  -> Service
  -> Repository / RPC
  -> PostgreSQL (transaction + constraint + audit)
```

### Kontrak Service

- Satu fungsi publik per operasi bisnis: `createOrder(input, ctx)`, `transitionWorkflow(orderId, input, ctx)`.
- `ctx` memuat `userId`, `role`, `permissions`, `ip`, `requestId`; tidak menerima `role` dari body.
- Service wajib memanggil `requirePermission(ctx, code)` sebelum operasi.
- Service mengembalikan DTO domain yang stabil; bukan row mentah database.
- Untuk operasi multi-tabel, service memanggil RPC dan memetakan error constraint ke `AppError`.

### Pola RPC Transaksional

- Gunakan RPC untuk: create order + items + QR + history + audit; recalculate; workflow transition + history + notification; create/verify/reverse payment + status order + audit; inventory movement + update stock + audit; QC complete + gate check + audit.
- RPC menerima `p_user_id`, `p_payload jsonb`, dan parameter terkait; validasi bentuk payload juga di RPC untuk pertahanan berlapis.
- Lock baris yang relevan (`SELECT ... FOR UPDATE`) sebelum mengubah status/stok/saldo.
- RPC tidak mengembalikan data yang tidak boleh dilihat role.

### Feature Flag dan Konfigurasi

- Jangan hardcode nama bisnis, due date default, format nomor, atau checklist QC; baca dari `business_settings` dengan cache per request.
- AI Assistant berada di balik feature flag `ai_assistant_enabled` dan hanya untuk scope pasca-MVP yang disetujui.

## Business Rules

- BR-002, BR-004, BR-008, BR-009, BR-010, BR-011, BR-012, BR-013, BR-015 wajib dijaga di service/database.
- Perubahan status, pembayaran, stok, dan koreksi harus menghasilkan audit log.
- Jangan mengubah data historis; gunakan reversal, koreksi beralasan, atau soft delete.
- Batas hari laporan mengikuti `Asia/Jakarta`, bukan timezone server.

## Security Considerations

- Semua endpoint internal memerlukan sesi valid dan permission server.
- Service role hanya untuk operasi admin yang sudah diotorisasi; bukan default query.
- RPC `SECURITY DEFINER` wajib `SET search_path = ''`, revoke execute dari `public`, grant ke role yang tepat.
- Jangan percaya `order_id`, `user_id`, `role`, `total`, atau `price` dari body tanpa verifikasi kepemilikan/otoritas.
- Rate limit untuk endpoint sensitif; idempotency untuk pembayaran dan operasi tulis penting.

## Performance Considerations

- Pilih kolom yang dibutuhkan; hindari `select('*')` pada list besar.
- Pagination server-side untuk semua list; batasi `limit` maksimum 100.
- Gunakan RPC/aggregate untuk dashboard dan laporan, bukan N+1 query.
- Jangan cache data terautentikasi lintas user; revalidasi path/tag setelah mutasi.
- Lazy-load komponen berat (chart, QR scanner, PDF preview).

## Accessibility Considerations

Arsitektur harus mendukung loading, error, dan empty state yang dapat diumumkan ke screen reader. Server action/route tidak boleh mengandalkan interaksi desktop-only. Detail ada di `laundryos-accessibility`.

## Anti-Patterns

- Business logic di `page.tsx`, komponen, atau route handler.
- Dua implementasi aturan harga/pembayaran di Server Action dan Route Handler.
- Query database langsung dari komponen client.
- `select('*')` tanpa kebutuhan, N+1 query, atau fetch semua data lalu filter di memori.
- Menangkap error lalu mengembalikan `{ success: true }`.
- Memakai service role untuk melewati RLS tanpa pemeriksaan izin.
- Menyimpan uang sebagai float atau waktu lokal tanpa timezone.
- Menambah layer/abstraksi untuk satu kali pemakaian.

## Required Workflow

1. Petakan task ke FR/BR/AC dan modul pemilik.
2. Tentukan apakah operasi single-table atau multi-table; jika multi-table, rancang RPC.
3. Definisikan kontrak input/output/error dan permission.
4. Implementasi database/RPC -> service -> delivery layer -> UI.
5. Tambahkan test unit/integration dan audit assertions.
6. Review arsitektur, keamanan, dan dokumentasi.

## Testing Requirements

- Unit test untuk service dengan dependency di-mock.
- Integration test RPC terhadap Supabase lokal: sukses, constraint violation, rollback, konkurensi.
- Test otorisasi: role tidak berhak ditolak di server.
- Test idempotency untuk operasi tulis penting.
- Test bahwa route handler dan server action memanggil service yang sama (kontrak).

## Acceptance Criteria

- Tidak ada business logic harga/pembayaran/stok/workflow di UI.
- Semua operasi multi-tabel atomik dan teruji rollback.
- Error response konsisten dan tidak membocorkan detail internal.
- Permission diperiksa server untuk setiap operasi.
- Audit log tercatat untuk operasi penting.
- Dependency antar-modul sesuai aturan.

## Deliverables

- Struktur modul dan kontrak service.
- RPC/transaction design dan error mapping.
- ADR untuk keputusan arsitektur.
- Test dan dokumentasi arsitektur.

## Definition of Done

- Implementasi mengikuti dependency rule dan tidak ada duplikasi aturan.
- Operasi multi-tabel lulus test atomisitas/konkurensi.
- Otorisasi, validasi, audit, dan error mapping terbukti.
- `docs/ARCHITECTURE.md` dan ADR diperbarui.
- Review `system-architect` dan `security-engineer` selesai.

## Related Skills

`laundryos-database`, `laundryos-api`, `laundryos-auth-rbac`, `laundryos-security`, `laundryos-performance`, `laundryos-testing`.
