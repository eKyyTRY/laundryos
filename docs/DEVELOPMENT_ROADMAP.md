# Development Roadmap LaundryOS

**Status:** Approved  
**Authority:** `product-manager` + `system-architect`  
**Sumber terkait:** `PRD.md` §15, `AGENTS.md`

> Roadmap ini berbasis fase dan exit criteria, bukan estimasi tanggal. Setiap fase hanya dimulai setelah gate fase sebelumnya terpenuhi.

## Ringkasan Fase

| Fase | Fokus | Agent Utama | Exit Gate |
|---|---|---|---|
| 0 | Agent system & dokumentasi | `system-architect`, `technical-writer` | Dokumen & skill lengkap, konsisten |
| 1 | Foundation | `database-engineer`, `backend-engineer`, `frontend-engineer` | Auth, RBAC, migration, layout dashboard lulus test |
| 2 | Core Management | `backend-engineer`, `frontend-engineer`, `qa-engineer` | Pelanggan, layanan, order, pricing, nota lulus AC |
| 3 | Laundry Operations | `backend-engineer`, `frontend-engineer`, `qa-engineer` | Workflow, QR, operator, QC, history lulus AC |
| 4 | Financial Management | `backend-engineer`, `database-engineer`, `security-engineer` | Payment, expense, inventory, reversal lulus AC |
| 5 | Reporting | `backend-engineer`, `frontend-engineer`, `qa-engineer` | Dashboard, laporan, export konsisten |
| 6 | Finalization | `qa-engineer`, `security-engineer`, `devops-engineer` | UAT, keamanan, backup, deploy production |

## Fase 0 — Agent System & Dokumentasi (Selesai)

**Deliverables**

- `PRD.md`, `AGENTS.md`, `README.md`.
- 11 definisi agent di `.agents/agents/`.
- 27 skill di `.agents/skills/`.
- Dokumen di `docs/`: ARCHITECTURE, DATABASE, API, DESIGN_SYSTEM, TYPOGRAPHY, ANIMATION_GUIDELINES, WRITING_STYLE_GUIDE, AI_ASSISTANT, SECURITY, TESTING, DEVELOPMENT_ROADMAP, CHANGELOG.
- ADR index untuk keputusan aditif (QR ciphertext, expense cancel, QC snapshot/foto, idempotency, settings, AI opsional).

**Exit Gate**

- Semua skill memiliki 19 bagian wajib.
- Tidak ada kontradiksi dengan PRD.
- AI Assistant ditandai opsional pasca-MVP.
- Definisi metrik keuangan dan permission matrix konsisten.

## Fase 1 — Foundation

**Scope (PRD Phase 1)**

- Project setup Next.js App Router + TypeScript + Tailwind + shadcn/ui.
- Supabase local/project, migration awal seluruh tabel PRD + kolom aditif.
- Seed role, permission, kategori, template QC, settings.
- Supabase Auth, login, logout, reset password, proxy sesi Next.js 16.
- RBAC server-side, RLS, helper permission.
- Layout dashboard, sidebar/topbar, design token, komponen dasar.

**Deliverables**

- `supabase/migrations/` awal, `seed.sql`, `config.jsonc` (format konfigurasi Supabase CLI 3.x).
- `src/lib/supabase/{client,server,admin}.ts`.
- `src/lib/auth`, `src/lib/permissions`, `src/proxy.ts` (pengganti `middleware.ts` di Next.js 16).
- Halaman login/forgot-password, dashboard shell.
- Token CSS, font, komponen UI dasar.
- Test auth, RBAC, RLS.

**Exit Gate**

- AC-001 lulus.
- Migration dari nol lulus.
- Owner dapat login; user nonaktif ditolak; operator tidak bisa akses route terlarang.
- RLS teruji untuk semua role.
- Pipeline CI dasar (lint, typecheck, unit, build) hijau.

**Risiko**

- RLS/helper permission salah -> review `security-engineer` wajib.
- Service role bocor ke client -> `server-only` + secret scan.

## Fase 2 — Core Management

**Scope (PRD Phase 2)**

- Manajemen pelanggan (search, riwayat, statistik).
- Manajemen layanan + histori harga.
- Manajemen pesanan kiloan/satuan/fixed.
- Perhitungan harga, snapshot, berat aktual, diskon, biaya tambahan.
- Nomor pesanan unik, QR generate (dasar), nota/receipt.
- Edit policy, cancel beralasan.

**Deliverables**

- Service/RPC customer, service, order, pricing.
- Endpoint dan UI terkait.
- RPC `create_order`, `recalculate_order`, `generate_order_number`.
- Receipt PDF/print.
- Test AC-002, AC-003, snapshot, atomicity.

**Exit Gate**

- AC-002, AC-003 lulus.
- Order + item + QR + history + audit atomik.
- Nomor unik pada request bersamaan.
- Perubahan harga tidak mengubah order lama.
- Nota akurat.

**Risiko**

- Perhitungan berat/diskon/pembulatan -> test angka eksplisit.
- Edit order setelah diproses -> guard server.

## Fase 3 — Laundry Operations

**Scope (PRD Phase 3)**

- Workflow engine 9 tahap + CANCELLED.
- Gate QC, owner correction, cancel.
- QR scan, rotate/revoke, halaman scan.
- Operator queue, overdue, due soon.
- QC template, inspeksi, foto private, damage/stain.
- Order history.

**Deliverables**

- RPC workflow + QC.
- Halaman operator/queue, scan, QC.
- Endpoint workflow/QC.
- Notifikasi operasional dasar.
- Test AC-004, AC-005, AC-008.

**Exit Gate**

- AC-004, AC-005, AC-008 lulus.
- Transisi invalid/QC gagal diblokir.
- Token QR invalid/revoked tidak membocorkan data.
- Alur scan + update status berfungsi di mobile.
- Audit/history lengkap.

**Risiko**

- Race condition transisi -> row lock + test konkurensi.
- Upload foto -> validasi MIME/ukuran, bucket private.

## Fase 4 — Financial Management

**Scope (PRD Phase 4)**

- Payment CASH/QRIS/BANK_TRANSFER, verify/reject, reversal/refund.
- Perhitungan payment_status, anti-overpayment, idempotency.
- Expense + cancel.
- Inventory item, kategori, supplier, transaksi stok, average cost, low stock.
- Audit dan notifikasi finansial/stok.

**Deliverables**

- RPC payment/verify/reject/reverse, `idempotency_keys`.
- RPC inventory, low stock alert.
- Endpoint + UI payment, expense, inventory.
- Test AC-006, AC-007, AC-009 (finance source), idempotency, konkurensi.

**Exit Gate**

- AC-006, AC-007 lulus.
- Tidak ada duplikasi pembayaran.
- Pembayaran verified immutable; reversal beralasan.
- Stok negatif ditolak default.
- Audit transaksi keuangan/stok lengkap.

**Risiko**

- Overpayment/duplikasi -> idempotency + lock + test.
- Stok negatif bersamaan -> row lock + constraint.

## Fase 5 — Reporting

**Scope (PRD Phase 5)**

- Dashboard KPI + chart + widget.
- Laporan order, revenue, payment, expense, inventory, service, customer, employee, delayed.
- Filter periode/status/payment/layanan/karyawan.
- Export PDF/XLSX.
- Notifikasi center, audit viewer OWNER.

**Deliverables**

- RPC agregasi dashboard/laporan.
- Halaman dashboard/laporan/notifikasi/audit.
- Export service + UI.
- Test AC-009, AC-011, AC-012, timezone, konsistensi export.

**Exit Gate**

- AC-009, AC-011, AC-012 lulus.
- Angka dashboard = laporan = ekspor.
- Unverified payment tidak dihitung cash received.
- Operator tidak dapat mengakses laporan.
- Export dapat dibuka dan akurat.

**Risiko**

- Definisi metrik berbeda antar query -> satu RPC agregasi.
- Timezone -> test batas 00:00 WIB.

## Fase 6 — Finalization

**Scope (PRD Phase 6)**

- Security review menyeluruh.
- Unit/integration/E2E lengkap.
- Performance optimization.
- Backup/restore configuration + uji restore.
- Deployment production + monitoring.
- UAT dengan owner/admin/operator.

**Deliverables**

- Laporan QA + release gate.
- Laporan security review.
- Runbook deployment/rollback/backup.
- Monitoring/alert.
- Dokumentasi final + changelog.

**Exit Gate**

- Definition of Done PRD §16 terpenuhi.
- Semua AC-001 s/d AC-013 lulus.
- Tidak ada temuan critical/high.
- Backup/restore teruji.
- Deployment production aman.
- UAT disetujui.

## Post-MVP (Opsional)

- AI Assistant (setelah ADR, feature flag, review keamanan, evaluasi).
- Payment gateway otomatis.
- WhatsApp Business API.
- Customer loyalty.
- Advanced inventory costing.
- Machine capacity management.
- Demand forecasting.
- Multi-outlet.
- Accounting double-entry.
- Online booking.

## Dependencies & Parallelization

```text
Fase 0 (selesai)
  -> Fase 1 Foundation
       -> Fase 2 Core Management
            -> Fase 3 Laundry Operations
            -> Fase 4 Financial Management (dapat mulai paralel setelah order/pricing stabil)
                 -> Fase 5 Reporting
                      -> Fase 6 Finalization
```

- Fase 3 dan 4 dapat berjalan paralel terbatas setelah schema order/payment disepakati.
- Fase 5 menunggu sumber data fase 2–4 stabil.
- Setiap fase wajib melalui gate `qa-engineer` + `system-architect` + review keamanan untuk perubahan sensitif.

## Referensi

- `PRD.md` §15–§16
- `AGENTS.md`
- `.agents/skills/laundryos-documentation/SKILL.md`
- `docs/TESTING.md`
- `docs/SECURITY.md`
