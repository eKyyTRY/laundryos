# Testing LaundryOS

**Status:** Approved  
**Authority:** `qa-engineer` + `system-architect`  
**Sumber terkait:** `PRD.md` §13–§14, `.agents/skills/laundryos-testing/SKILL.md`

## 1. Tujuan

Membuktikan bahwa aturan bisnis, keamanan, integritas data, dan pengalaman pengguna LaundryOS bekerja sesuai acceptance criteria serta mencegah regresi pada alur kritis.

## 2. Tools

| Layer | Tool | Cakupan |
|---|---|---|
| Unit | Vitest | pricing, payment status, workflow, inventory, permission, report aggregation, validator |
| Component | Vitest + React Testing Library | form, StatusBadge, DataTable, dialog, error/empty state |
| Integration | Vitest + Supabase local | RPC, constraint, RLS, idempotency, audit, transaksi |
| E2E | Playwright | alur kritis, role, responsive, scan QR |
| Accessibility | axe-core/Playwright | halaman utama, form, dialog |
| Performance | Lighthouse/Web Vitals | dashboard, orders, reports |

## 3. Struktur

```text
tests/
├── unit/          # *.test.ts
├── integration/   # *.int.test.ts
├── e2e/           # *.spec.ts
├── fixtures/      # data uji eksplisit
└── helpers/       # auth, seed, cleanup
```

## 4. Prinsip

1. Test behavior, bukan implementasi.
2. Risk-based: uang, stok, auth, QC, data pribadi diuji paling dalam.
3. Deterministik: waktu terkontrol, data eksplisit, tanpa flaky.
4. Tidak memakai data produksi.
5. Setiap bug kritis mendapat test regresi.
6. Test kritis gagal = tidak rilis.

## 5. Data Uji

Seed fixture:

- Roles OWNER, ADMIN, OPERATOR; user nonaktif.
- Pelanggan contoh.
- Layanan: Cuci Komplit `PER_KG` Rp7.000; Bed Cover `PER_ITEM` Rp20.000; Paket Express `FIXED` Rp50.000.
- Bahan stok 20, minimum 5, average price 25.000.
- Supplier, kategori expense, template QC default, settings default.
- Order contoh total Rp75.000 (5 kg × 7.000 + 2 × 20.000).

Aturan:

- Jangan bergantung pada jam nyata untuk batas hari; gunakan waktu tetap/injeksi.
- Environment test berjalan UTC untuk membuktikan konversi `Asia/Jakarta`.
- Cleanup antar-test (truncate schema test/rollback).
- Jangan memakai password/kredensial production.

## 6. Matriks AC → Test

| AC | Test Wajib |
|---|---|
| AC-001 Auth | login aktif/nonaktif; operator akses finance 403 |
| AC-002 Order | create order + item atomik; total benar; gagal item -> rollback |
| AC-003 Pricing | 5 kg × 7.000 = 35.000; 2 × 20.000 = 40.000; snapshot tidak berubah setelah update harga |
| AC-004 Workflow | transisi valid/invalid; status, history, actor, timestamp |
| AC-005 QR | generate; resolve valid; invalid/revoked tidak membocorkan data; tanpa sesi ditolak |
| AC-006 Payment | 50.000 -> PARTIAL; +25.000 -> PAID; pending tidak dihitung; duplikat tidak dobel |
| AC-007 Inventory | 20 - 5 = 15; negatif ditolak; transaksi tercatat |
| AC-008 QC | semua required lulus -> siap; satu gagal/NULL -> blokir |
| AC-009 Finance | revenue/cash/receivable/expense terpisah; pending tidak cash |
| AC-010 Employee | owner create/assign; admin/operator ditolak |
| AC-011 Reports | filter periode; export = tampilan |
| AC-012 Audit | actor/action/entity/time/old/new; tidak dapat diedit |
| AC-013 Responsive | halaman inti di 360/768/1280; alur mobile |

## 7. Unit Test Wajib

### Pricing

- PER_KG: 5 × 7.000 = 35.000; desimal 5,25 × 7.000 = 36.750; pembulatan half-up.
- Dua item PER_KG dalam satu pesanan ditolak (mencegah berat ditagih ganda).
- PER_ITEM: 2 × 20.000 = 40.000.
- FIXED: quantity × harga.
- Diskon, biaya tambahan, total 0, diskon > subtotal ditolak.
- Minimum quantity.
- Berat aktual menggantikan estimasi.
- Recalculate setelah berat berubah.

### Payment Status

- Total 75.000; belum bayar -> UNPAID.
- 50.000 verified -> PARTIAL.
- +25.000 verified -> PAID.
- 50.000 pending -> tetap UNPAID.
- 50.000 pending + 50.000 pending -> tidak dihitung; verify kedua dicek overpayment.
- Reversal penuh -> REFUNDED.
- Reversal sebagian -> PARTIAL (atau PAID bila sisa menutup total, sesuai formula).
- Overpayment ditolak.
- Total 0 -> PAID.

### Workflow

- Semua transisi berurutan valid.
- Lompat status ditolak.
- `READY_FOR_PICKUP` tanpa QC PASSED ditolak.
- `PACKAGING` tanpa QC PASSED ditolak.
- `COMPLETED` sebelum `READY_FOR_PICKUP` ditolak.
- Cancel tanpa alasan ditolak.
- Override owner tanpa alasan ditolak.
- `RECEIVED -> SORTING` order kiloan tanpa actual_weight ditolak.

### Inventory

- Delta tiap tipe transaksi.
- Average cost: stok 0; stok > 0.
- Negatif ditolak default; diizinkan hanya setting owner.
- Adjustment signed + notes wajib.

### Permission & Reports

- Matrix role per permission.
- Agregasi laporan dengan dataset eksplisit.
- Batas hari `Asia/Jakarta` (00:00 WIB).
- Revenue vs cash vs receivable vs expense.

## 8. Integration Test Wajib

- Create order: order + items + QR + history + audit atomik; nomor unik pada request bersamaan.
- Update service price: histori + audit; order lama tidak berubah.
- Payment: create idempotent, verify, reject, reverse; lock mencegah double pay.
- Inventory: stock out bersamaan tidak negatif; transaksi + audit.
- QC: complete + gate workflow; re-inspeksi.
- Workflow: dua transisi bersamaan hanya satu berhasil.
- RLS: anon, operator, admin, owner, nonaktif untuk tabel sensitif.
- Audit: old/new, immutability.
- Settings: validasi, audit, efek ke order baru.
- Employee: create + kompensasi gagal; guard owner terakhir.

## 9. E2E Playwright (Alur Kritis)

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

Skenario negatif tambahan:

- Operator akses `/finance` -> ditolak.
- Admin mencoba reverse payment -> ditolak.
- Scan token invalid/revoked -> pesan generik.
- Mobile viewport untuk scan, QC, payment.
- Submit ganda pembayaran -> hanya satu transaksi.

## 10. Matriks Role

Untuk setiap endpoint sensitif:

| Aktor | Ekspektasi |
|---|---|
| Tanpa sesi | 401 |
| User nonaktif | 403 |
| OPERATOR | 200 hanya untuk izinnya; 403 untuk payments, expenses, reports, employees, settings, audit |
| ADMIN | 200 sesuai izin; 403 untuk reverse, settings, employees, audit, service/inventory manage |
| OWNER | 200 untuk semua |
| Resource tidak berhak | 403/404 tanpa kebocoran data |

## 11. RLS Test

- Gunakan JWT role nyata atau `set local role`/claims, bukan service role.
- Uji SELECT/INSERT/UPDATE/DELETE untuk tiap tabel sensitif.
- `audit_logs`: user aplikasi tidak dapat INSERT/UPDATE/DELETE langsung.
- `notifications`: hanya milik sendiri.
- Storage: QC photo tidak dapat diakses tanpa izin.

## 12. Accessibility & Responsive

- axe: 0 critical/serious di halaman utama.
- Keyboard-only: login, order, scan fallback, workflow, QC, payment, report.
- Screen reader: error form, dialog, toast, status.
- Zoom 200%, reflow 320px.
- Viewport 360×800, 768×1024, 1280×800.
- Reduced motion.

## 13. Performance & Security

- Lighthouse/Web Vitals: LCP < 2.5s, INP < 200ms, CLS < 0.1 (p75).
- `EXPLAIN` query dashboard/laporan.
- Test negatif: IDOR, privilege escalation, overpayment, duplicate, upload berbahaya, QR invalid.
- Secret/dependency scan di CI.

## 14. CI & Release Gate

Urutan CI:

1. Lint + typecheck.
2. Unit + component.
3. Build.
4. Integration (Supabase lokal).
5. E2E smoke/kritis.
6. Accessibility/performance (sesuai jadwal).
7. Security scan.

Release gate:

- Semua test wajib lulus.
- Tidak ada bug critical/high.
- Review keamanan selesai untuk perubahan sensitif.
- Release gate ditandatangani `qa-engineer` + `system-architect`.

## 15. Pelaporan Bug

Setiap bug memuat: judul, severity, langkah reproduksi, hasil yang diharapkan, hasil aktual, bukti (log/screenshot), environment, dan apakah perlu test regresi.

Severity:

- **Critical:** kehilangan data, kebocoran akses, pembayaran ganda/salah total.
- **High:** alur inti gagal, gate QC/workflow bocor, laporan keuangan salah.
- **Medium:** workaround tersedia, UI rusak sebagian.
- **Low:** kosmetik/copy.

## 16. Referensi

- `.agents/skills/laundryos-testing/SKILL.md`
- `.agents/skills/laundryos-accessibility/SKILL.md`
- `.agents/skills/laundryos-security/SKILL.md`
- `.agents/skills/laundryos-performance/SKILL.md`
- `docs/API.md`

## 17. Implementasi Pengujian Fase 6

- **Unit test (Vitest, 13 file, 99 test lulus):** schema karyawan/settings (`admin-settings-schema.test.ts`), validasi upload logo + magic bytes (`logo-upload.test.ts`), rate limit (`rate-limit.test.ts`), plus seluruh test Fase 2–5.
- **Verifikasi semantik database (PGlite, 273 pemeriksaan lulus):** seluruh migration dari nol + seed + skenario Fase 6 — create/update/status karyawan + audit, guard owner aktif terakhir & self-deactivation, otorisasi admin/operator ditolak, validasi setiap key settings + key tak dikenal, path logo valid/invalid, `generate_order_reminders` memakai `notifications.due_soon_hours` + dedup, `generate_all_order_reminders` hanya `service_role` + dedup + penerima, `cleanup_expired_idempotency_keys`, `start_quality_check` memprioritaskan `qc.default_template_id`.
- **Static check:** `npm run typecheck`, `npm run lint`, dan `npm run build` lulus; route `/employees*`, `/settings`, `/api/v1/employees*`, `/api/v1/settings*`, `/api/health`, `/api/cron/reminders` terbangun.
- **Belum terverifikasi di lingkungan ini:** Supabase lokal/Docker nyata, unggah/baca logo di Supabase Storage, pengiriman email reset password, E2E Playwright/browser, uji restore backup, dan UAT manusia. Lihat `docs/QA_REPORT.md` dan `docs/UAT_CHECKLIST.md`.
