---
name: laundryos-testing
description: Strategi pengujian LaundryOS untuk unit, integration, E2E Playwright, matriks role, RLS, kalkulasi keuangan, workflow, QC, inventory, aksesibilitas, dan performa.
---

# LaundryOS Testing

## Skill Name

`laundryos-testing`

## Description

Skill ini menetapkan strategi, tools, cakupan, data uji, dan release gate pengujian LaundryOS, termasuk pemetaan ke acceptance criteria PRD.

## Purpose

Membuktikan bahwa aturan bisnis, keamanan, dan pengalaman pengguna bekerja sebelum rilis, serta mencegah regresi pada alur kritis.

## Project Context

Stack: Next.js + TypeScript + Supabase. Rekomendasi tools: Vitest untuk unit/integration, React Testing Library untuk komponen, Playwright untuk E2E, Supabase local untuk integration, axe untuk aksesibilitas. Tidak ada data produksi dalam test.

## Scope and Responsibilities

Mencakup:

- Piramida test dan tools.
- Unit: harga, status bayar, workflow, stok, permission, agregasi laporan.
- Integration: RPC, constraint, RLS, idempotency, audit.
- E2E: 11 skenario kritis PRD.
- Role matrix, keamanan, aksesibilitas, responsif, performa.
- Data uji, fixture, CI, release gate.

Tidak mencakup implementasi fitur.

## Core Principles

1. **Test behavior, not implementation** — fokus aturan dan kontrak.
2. **Risk-based** — alur uang, stok, auth, QC, dan data pribadi diuji paling dalam.
3. **Deterministic** — data eksplisit, waktu terkontrol, tidak flaky.
4. **Fast feedback** — unit cepat; integration/E2E di pipeline.
5. **No prod data** — fixture lokal/test.
6. **Regression proof** — setiap bug kritis mendapat test.
7. **Gate** — test kritis gagal = tidak rilis.

## Technical Standards

### Tools

| Layer | Tool | Cakupan |
|---|---|---|
| Unit | Vitest | pricing, payment status, workflow, inventory, permission, report aggregation, validators |
| Component | Vitest + React Testing Library | form, StatusBadge, DataTable, dialog, error state |
| Integration | Vitest + Supabase local | RPC, constraint, RLS, idempotency, audit, transaksi |
| E2E | Playwright | alur kritis, role, responsive, scan |
| Accessibility | axe-core/Playwright | halaman utama, form, dialog |
| Performance | Lighthouse/Web Vitals | dashboard, orders, reports |

### Struktur

```text
tests/
├── unit/          # *.test.ts
├── integration/   # *.int.test.ts (Supabase local)
├── e2e/           # *.spec.ts (Playwright)
├── fixtures/      # data uji eksplisit
└── helpers/       # auth, seed, cleanup
```

### Data Uji

- Seed role/permission, user OWNER/ADMIN/OPERATOR/nonaktif, pelanggan, layanan (PER_KG 7000, PER_ITEM 20000, FIXED), supplier, bahan stok 20, template QC, settings.
- Gunakan UUID tetap untuk fixture atau ambil dari helper; jangan mengandalkan urutan auto-increment.
- Waktu uji: gunakan jam tetap/injeksi waktu untuk batas hari `Asia/Jakarta`; jangan bergantung pada jam nyata untuk test tanggal.
- Cleanup antar-test (truncate schema test atau transaksi rollback).

### Matriks AC → Test

| AC | Test Wajib |
|---|---|
| AC-001 Auth | login aktif/nonaktif, operator akses finance 403 |
| AC-002 Order | create order + item atomik, total benar |
| AC-003 Pricing | 5kg×7000=35000, 2×20000=40000, snapshot tidak berubah |
| AC-004 Workflow | transisi valid/invalid, history, actor, timestamp |
| AC-005 QR | generate, resolve valid, invalid/revoked tidak bocor |
| AC-006 Payment | 50k PARTIAL, +25k PAID, pending tidak dihitung, duplikat tidak dobel |
| AC-007 Inventory | 20-5=15, negatif ditolak, transaksi tercatat |
| AC-008 QC | semua required lulus -> siap; satu gagal -> blokir |
| AC-009 Finance | revenue/cash/receivable/expense terpisah; pending tidak cash |
| AC-010 Employee | owner create/assign; operator/admin ditolak |
| AC-011 Reports | filter periode; export = tampilan |
| AC-012 Audit | actor/action/entity/time/old/new; tidak dapat diedit |
| AC-013 Responsive | halaman inti di 360/768/1280; alur mobile |

### Role Matrix Test

Untuk setiap endpoint sensitif uji: tanpa sesi (401), OWNER (200/201), ADMIN (sesuai izin), OPERATOR (sesuai izin/403), user nonaktif (403). Resource tidak sesuai izin -> 403/404. Jangan hanya menguji UI.

### E2E Kritis (Playwright)

1. Login sebagai owner.
2. Buat karyawan.
3. Buat pelanggan.
4. Buat pesanan laundry.
5. Cetak nota.
6. Scan QR.
7. Update workflow.
8. Selesaikan QC.
9. Catat pembayaran.
10. Selesaikan pesanan.
11. Lihat laporan keuangan.

Tambahan: operator mencoba akses `/finance` -> ditolak; admin mencoba reverse payment -> ditolak; scan token invalid -> pesan generik; mobile viewport untuk scan/QC/payment.

## Implementation Guidelines

- Mock provider eksternal (Supabase admin, AI) di unit; integration memakai Supabase lokal.
- Test RPC dengan dua koneksi bersamaan untuk konkurensi (order number, stock out, payment idempotency).
- Test RLS memakai JWT role sebenarnya atau `set local role`/claims, bukan service role.
- Untuk test audit, assert old/new dan actor.
- Untuk test laporan, gunakan dataset kecil dengan angka yang dihitung manual.
- E2E memakai storage state per role; jangan login ulang di setiap test bila bisa.
- Test tanggal memakai timezone `Asia/Jakarta`; pastikan environment test UTC untuk membuktikan konversi.
- Jalankan axe pada halaman utama; simpan laporan.
- Test responsive dengan viewport 360×800, 768×1024, 1280×800.

## Business Rules

- Semua AC di PRD §13 wajib memiliki test.
- Test keuangan tidak boleh memakai floating point.
- Test workflow harus mencakup gate QC dan larangan lompat status.
- Test inventory harus mencakup stok negatif dan konkurensi.
- Test payment harus mencakup pending, partial, paid, refunded, reversal, idempotency.
- Test audit harus membuktikan immutability.

## Security Considerations

- Test negatif wajib: IDOR, privilege escalation, token QR invalid, upload berbahaya, overpayment, duplicate request.
- Jangan menyimpan kredensial test production.
- Test user password hanya untuk environment lokal/test.
- Pastikan test tidak meninggalkan data di production.

## Performance Considerations

- Unit test harus cepat (< 5 menit total).
- Integration/E2E boleh lebih lama tetapi paralel terkontrol.
- Hindari sleep tetap; gunakan waitFor/condition.
- Test performa di pipeline terpisah/nightly bila berat.
- Bersihkan data test agar tidak memperlambat.

## Accessibility Considerations

- axe untuk halaman utama dan state error.
- Keyboard test untuk dialog, form, scanner fallback.
- Test reduced motion.
- Test zoom 200%/viewport 320px.

## Anti-Patterns

- Hanya test happy path.
- Test UI tanpa test service/RPC.
- Memakai service role untuk test RLS.
- Skip test tanpa tiket.
- Test bergantung pada jam nyata.
- Flaky test dibiarkan.
- Data dummy dianggap bukti produksi.
- Menghapus test yang gagal alih-alih memperbaiki bug.

## Required Workflow

1. Petakan AC/BR ke test case.
2. Siapkan fixture eksplisit.
3. Tulis unit -> integration -> E2E sesuai risiko.
4. Jalankan lokal dan CI.
5. Laporkan hasil + bukti.
6. Update test regresi dan release gate.

## Testing Requirements

Ini adalah inti skill; penuhi matriks AC, role, keamanan, aksesibilitas, responsif, dan performa di atas.

## Acceptance Criteria

- Semua AC memiliki test/bukti.
- Test kritis lulus di CI.
- Matriks role dan RLS lulus.
- E2E 11 skenario lulus.
- Tidak ada flaky test yang diabaikan.
- Laporan cakupan tersedia.

## Deliverables

- Test plan, test otomatis, fixture, laporan.
- Update `docs/TESTING.md` dan changelog.

## Definition of Done

- Semua test wajib lulus.
- Bug kritis memiliki test regresi.
- Release gate ditandatangani `qa-engineer` + `system-architect`.
- Bukti tersimpan di CI/laporan.

## Related Skills

`laundryos-security`, `laundryos-order-pricing`, `laundryos-payments-finance`, `laundryos-workflow`, `laundryos-inventory`, `laundryos-quality-control`, `laundryos-accessibility`, `laundryos-responsive-layout`.
