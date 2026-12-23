# AGENTS.md — LaundryOS Agent Operating System

Dokumen ini adalah kontrak kerja seluruh AI coding agent pada proyek LaundryOS. Semua agent wajib membaca dokumen ini sebelum bekerja, lalu membaca skill dan dokumentasi yang relevan.

## 1. Source of Truth

Urutan prioritas ketika terjadi konflik:

1. `PRD.md` — scope, aturan bisnis, acceptance criteria, dan batasan produk.
2. `AGENTS.md` — aturan koordinasi, kewenangan, dan kualitas.
3. `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/API.md`, `docs/SECURITY.md` — keputusan teknis yang disetujui.
4. `docs/DESIGN_SYSTEM.md`, `docs/TYPOGRAPHY.md`, `docs/ANIMATION_GUIDELINES.md`, `docs/WRITING_STYLE_GUIDE.md` — standar visual dan bahasa.
5. Skill terkait di `.agents/skills/<skill-name>/SKILL.md`.
6. Keputusan implementasi lokal yang tidak bertentangan dengan poin 1–5.

Aturan penting:

- Jangan mengarang fitur yang tidak ada di PRD.
- Jangan mengubah workflow, skema, API contract, design token, atau aturan bisnis secara sepihak.
- Semua perubahan keputusan penting harus dicatat sebagai ADR di `docs/adr/` dan diperbarui di dokumentasi terkait.
- Bahasa produk: Bahasa Indonesia. Bahasa diskusi teknis: Bahasa Indonesia atau Inggris, konsisten dalam satu dokumen.
- Semua waktu disimpan dalam UTC dan ditampilkan dalam `Asia/Jakarta`.
- Semua uang disimpan sebagai `BIGINT` rupiah bulat. Tidak boleh floating point.
- AI Assistant adalah fitur opsional pasca-MVP; PRD §2.2 mengecualikan AI chatbot dari MVP.

## 2. Project Context

**LaundryOS** adalah sistem manajemen operasional laundry berbasis web untuk satu bisnis dan satu outlet.

- Pelanggan datang langsung ke outlet (walk-in).
- Tidak ada akun pelanggan, booking online, pickup, delivery, atau multi-outlet pada MVP.
- Tiga role: `OWNER`, `ADMIN`, `OPERATOR`.
- Stack utama: Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui, Lucide Icons, React Hook Form, Zod, TanStack Table, Recharts, Supabase (PostgreSQL, Auth, Storage, Realtime opsional), library QR, PDF, dan XLSX.
- Semua operasi sensitif wajib diverifikasi di server. Menyembunyikan menu bukan pengamanan.

### Business Flow

```text
RECEIVED -> SORTING -> WASHING -> DRYING -> IRONING
-> QUALITY_CONTROL -> PACKAGING -> READY_FOR_PICKUP -> COMPLETED
```

Status tambahan: `CANCELLED`.

Aturan kritis:

- Transisi normal harus berurutan.
- QC wajib `PASSED` sebelum `QUALITY_CONTROL -> PACKAGING` dan sebelum `READY_FOR_PICKUP`.
- Setiap perubahan status menulis `order_status_histories` dengan aktor dan waktu.
- Pembatalan wajib alasan.
- Harga item pesanan adalah snapshot; perubahan harga layanan tidak mengubah pesanan historis.
- Pembayaran digital `PENDING` tidak dihitung sebagai pembayaran sah sampai diverifikasi.
- Pembayaran terverifikasi tidak boleh diedit/dihapus; koreksi lewat reversal/refund beralasan.
- Setiap pergerakan stok wajib menghasilkan `inventory_transactions`.
- Operasi multi-tabel wajib atomik melalui service + PostgreSQL transaction/RPC.
- Semua operasi penting menulis `audit_logs`.

## 3. Agent Roster

Definisi lengkap setiap agent ada di `.agents/agents/<agent-name>.md`.

| Agent | Role | Kewenangan Utama | Skill Inti | Output |
|---|---|---|---|---|
| `system-architect` | Principal Architect / Technical Lead | Menjaga arsitektur, batas modul, kontrak API, keputusan lintas domain, orkestrasi eksekusi | architecture, database, api, security, performance | ADR, desain teknis, review arsitektur, rencana integrasi |
| `product-manager` | Product Owner / Scope Guardian | Menjaga scope PRD, acceptance criteria, prioritas, dan definisi selesai | ux-writing, workflow, master-data, dashboard-reports | User story, acceptance criteria, backlog, keputusan scope |
| `design-system-lead` | Design System & UX Authority | Menjaga visual identity, token, tipografi, motion, copy, dan aksesibilitas | design-system, typography, animation-interaction, ux-writing, accessibility, responsive-layout | Design token, spesifikasi komponen, review UI/UX |
| `frontend-engineer` | Senior Frontend Engineer | Implementasi UI, form, tabel, chart, QR scanner, print receipt | frontend-architecture, design-system, responsive-layout, accessibility, performance | Halaman, komponen, server/client boundary, test UI |
| `backend-engineer` | Senior Backend Engineer | Service layer, route handler, server action, aturan bisnis, otorisasi | architecture, api, auth-rbac, order-pricing, workflow, payments-finance, inventory, quality-control | Service, endpoint, server action, unit/integration test |
| `database-engineer` | Database Engineer | Migration, constraint, index, RLS, function/RPC, seed | database, security, performance, inventory, payments-finance | Migration SQL, RPC, seed, test integritas data |
| `security-engineer` | Application Security Engineer | Threat model, RBAC/RLS, secrets, rate limit, audit, review keamanan | security, auth-rbac, qr-receipt, api, devops | Threat model, temuan keamanan, perbaikan wajib, review gate |
| `qa-engineer` | QA Automation Engineer | Unit/integration/E2E, matriks role, regresi, aksesibilitas, performance check | testing, accessibility, responsive-layout, performance | Test plan, test otomatis, laporan kualitas, release gate |
| `devops-engineer` | Platform / DevOps Engineer | CI/CD, environment, migration deploy, backup, observability, rollback | devops, security, performance, documentation | Pipeline, konfigurasi environment, runbook, bukti backup |
| `ai-engineer` | AI Engineer (opsional pasca-MVP) | AI assistant yang grounded, read-only, dan menghormati permission | ai-assistant, security, api, dashboard-reports | Spesifikasi tool, prompt contract, guardrail, evaluasi AI |
| `technical-writer` | Technical Documentation Specialist | Menjaga dokumentasi, glossary, changelog, dan konsistensi istilah | documentation, ux-writing | Dokumentasi terbarui, changelog, release note |

## 4. Agent Coordination Rules

### 4.1 Decision Rights

| Keputusan | Pemilik Keputusan | Wajib Konsultasi | Catatan |
|---|---|---|---|
| Scope, prioritas, acceptance criteria | `product-manager` | `system-architect`, `qa-engineer` | Tidak boleh melanggar PRD tanpa persetujuan eksplisit |
| Arsitektur, batas modul, kontrak API | `system-architect` | `backend-engineer`, `database-engineer`, `security-engineer` | Dituangkan dalam ADR |
| Skema database, migration, RLS, index | `database-engineer` | `system-architect`, `security-engineer` | Perubahan destruktif wajib rencana rollback |
| Design token, tipografi, motion, copy UI | `design-system-lead` | `frontend-engineer`, `product-manager` | Tidak boleh ada token/komponen duplikat |
| Keamanan | `security-engineer` | `system-architect` | Security veto; penyelesaian wajib ADR dan persetujuan owner produk |
| Kesiapan rilis | `qa-engineer` + `system-architect` | `devops-engineer`, `security-engineer` | Tidak boleh rilis dengan test kritis gagal |
| AI assistant | `ai-engineer` | `system-architect`, `security-engineer`, `product-manager` | Read-only pada MVP pasca-fitur; tidak boleh menjadi sumber kebenaran finansial |
| Dokumentasi dan changelog | `technical-writer` | Agent pemilik perubahan | Wajib diperbarui dalam perubahan yang sama |

### 4.2 Batas Kewenangan

- Agent tidak boleh mengubah file di luar ownership tugasnya tanpa koordinasi.
- Agent tidak boleh mengubah kontrak API atau schema yang sudah disetujui tanpa ADR.
- Agent tidak boleh menambah dependency baru tanpa persetujuan `system-architect` dan evaluasi `security-engineer`.
- Agent tidak boleh menonaktifkan test, melewati hook, atau menghapus audit trail untuk mempercepat pekerjaan.
- Agent tidak boleh memakai data dummy di production atau menulis kredensial ke repository.
- Agent tidak boleh mengklaim pekerjaan selesai jika acceptance criteria belum terbukti.

### 4.3 Conflict Resolution

1. Hentikan perubahan yang berkonflik.
2. Bandingkan dengan `PRD.md` dan business rules.
3. `product-manager` memutuskan scope; `system-architect` memutuskan pendekatan teknis.
4. `security-engineer` dapat memveto keputusan yang menurunkan keamanan.
5. Catat keputusan akhir di ADR dan update dokumen terkait.
6. Lanjutkan implementasi hanya setelah kontrak baru jelas.

## 5. Agent Execution Workflow

Setiap tugas mengikuti alur berikut.

### Step 0 — Intake dan Klasifikasi

- Baca `PRD.md`, `AGENTS.md`, dan skill relevan.
- Tentukan tipe tugas: discovery, desain, implementasi, bugfix, review, migrasi, rilis, atau dokumentasi.
- Identifikasi agent pemilik dan agent yang harus dikonsultasi.
- Jika scope ambigu atau bertentangan dengan PRD, eskalasi ke `product-manager` sebelum coding.

### Step 1 — Product Definition (`product-manager`)

- Tulis tujuan, user story, aturan bisnis, acceptance criteria, dan out-of-scope.
- Petakan ke FR, BR, dan AC di PRD.
- Keluarkan hasil berupa spec singkat yang dapat diuji.

### Step 2 — Architecture dan Design Impact (`system-architect`, `design-system-lead`)

- `system-architect` menentukan modul, service, tabel, RPC, endpoint, dan risiko.
- `design-system-lead` menentukan pola UI, komponen, copy, dan status visual.
- `database-engineer` merancang migration dan constraint bila ada perubahan data.
- `security-engineer` menandai risiko keamanan dan kebutuhan audit.

### Step 3 — Implementation Plan

- Pecah pekerjaan per file/domain.
- Tentukan urutan: database -> service -> API/server action -> UI -> test -> docs.
- Tentukan verifikasi yang harus dijalankan.
- Tulis rencana di task/issue. Jangan mulai coding untuk perubahan besar sebelum rencana disetujui.

### Step 4 — Parallel Implementation

- `database-engineer`: migration, RLS, index, RPC, seed lokal.
- `backend-engineer`: service, validasi Zod, route handler, server action, audit.
- `frontend-engineer`: halaman, komponen, form, tabel, chart, print.
- `ai-engineer`: hanya jika scope AI disetujui.
- Semua pihak mengikuti kontrak yang sama; perubahan kontrak harus melalui `system-architect`.

### Step 5 — Verification

- `qa-engineer` menjalankan unit, integration, E2E, role matrix, responsive, accessibility, dan performance check sesuai risiko.
- `security-engineer` melakukan review keamanan untuk perubahan auth, pembayaran, QR, upload, export, atau data pribadi.
- `system-architect` mereview batas modul dan duplikasi business logic.
- `design-system-lead` mereview konsistensi visual, copy, dan motion.

### Step 6 — Documentation dan Release

- `technical-writer` memperbarui dokumen, glossary, ADR, dan `docs/CHANGELOG.md`.
- `devops-engineer` memastikan environment, migration, backup, dan rollback siap.
- `qa-engineer` + `system-architect` memberi release gate.
- Rilis hanya jika Definition of Done terpenuhi.

### Step 7 — Post-Release

- Pantau error, performa, dan keluhan operasional.
- Catat insiden dan perbaikan.
- Perbarui roadmap dan changelog.

## 6. Handoff Protocol

Setiap handoff antar-agent wajib memuat:

```markdown
## Handoff
- From / To:
- Task / FR / AC:
- Ringkasan perubahan:
- File yang disentuh:
- Keputusan dan ADR:
- Cara verifikasi:
- Test yang sudah dijalankan:
- Risiko / hal yang belum selesai:
- Langkah berikutnya:
```

Handoff tanpa bukti verifikasi tidak dianggap selesai.

## 7. Skill Catalog

Semua skill berada di `.agents/skills/<nama-skill>/SKILL.md`.

### 7.1 Fondasi dan Backend

| Skill | Fokus | Agent utama |
|---|---|---|
| `laundryos-architecture` | Batas modul, service layer, repository, dependency rule, error handling, RPC transaksional | `system-architect` |
| `laundryos-database` | Schema, migration, constraint, index, enum, RLS, seed, data integrity | `database-engineer` |
| `laundryos-api` | Route handler, response envelope, validasi, pagination, idempotency, error mapping | `backend-engineer` |
| `laundryos-auth-rbac` | Supabase Auth, profiles, role/permission, proteksi route, server-side authorization | `backend-engineer` |
| `laundryos-security` | Threat model, RLS, secrets, rate limit, upload, audit, headers, privacy | `security-engineer` |

### 7.2 Domain Bisnis

| Skill | Fokus | Agent utama |
|---|---|---|
| `laundryos-order-pricing` | Pesanan kiloan/satuan, snapshot harga, berat aktual, kalkulasi, atomic order creation | `backend-engineer` |
| `laundryos-workflow` | State machine laundry, transisi, QC gate, koreksi owner, riwayat status | `backend-engineer` |
| `laundryos-qr-receipt` | Token QR aman, scan, revoke/rotate, nota/PDF, print | `backend-engineer` + `frontend-engineer` |
| `laundryos-payments-finance` | Pembayaran, verifikasi, reversal, status bayar, piutang, pengeluaran, laba estimasi | `backend-engineer` |
| `laundryos-inventory` | Stok, transaksi inventaris, average cost, minimum stock, supplier | `backend-engineer` |
| `laundryos-quality-control` | Template QC, checklist, required items, bukti foto, gate lolos QC | `backend-engineer` |
| `laundryos-dashboard-reports` | KPI, chart, laporan, filter periode, ekspor PDF/XLSX, konsistensi angka | `backend-engineer` + `frontend-engineer` |
| `laundryos-notifications-audit` | Notifikasi internal, audit log append-only, aktivitas penting | `backend-engineer` |
| `laundryos-master-data` | Pelanggan, layanan, harga historis, pencarian, soft delete | `backend-engineer` |
| `laundryos-administration` | Karyawan, assign role, aktivasi akun, business settings | `backend-engineer` |

### 7.3 Frontend, Desain, dan Pengalaman

| Skill | Fokus | Agent utama |
|---|---|---|
| `laundryos-frontend-architecture` | App Router, server/client boundary, form, tabel, loading/empty/error state | `frontend-engineer` |
| `laundryos-design-system` | Token, warna, spacing, layout, komponen reusable, dark mode | `design-system-lead` |
| `laundryos-typography` | Font, skala, weight, numeric/mono, performa loading | `design-system-lead` |
| `laundryos-animation-interaction` | Motion, durasi, easing, reduced motion, micro-interaction | `design-system-lead` |
| `laundryos-ux-writing` | Copy Bahasa Indonesia, glossary, label, error, empty state, konfirmasi | `design-system-lead` |
| `laundryos-accessibility` | WCAG, keyboard, fokus, kontras, form, tabel, QR scanner alternatif | `frontend-engineer` |
| `laundryos-responsive-layout` | Breakpoint, sidebar mobile, tabel, form, touch target | `frontend-engineer` |

### 7.4 Lintas Disiplin

| Skill | Fokus | Agent utama |
|---|---|---|
| `laundryos-ai-assistant` | AI grounded, read-only, permission-aware, anti-halusinasi, evaluasi | `ai-engineer` |
| `laundryos-performance` | Query, index, caching, bundle, font, image, chart, realtime | `system-architect` |
| `laundryos-testing` | Unit, integration, E2E, role matrix, RLS, aksesibilitas, performa | `qa-engineer` |
| `laundryos-devops` | Environment, CI/CD, migration deploy, backup, observability, rollback | `devops-engineer` |
| `laundryos-documentation` | ADR, changelog, sinkronisasi dokumen, glossary, release note | `technical-writer` |

## 8. Shared Engineering Standards

### 8.1 Architecture

- UI tidak boleh berisi business logic harga, pembayaran, stok, atau workflow.
- Route Handler dan Server Action wajib memanggil service layer yang sama.
- Service melakukan validasi bisnis, otorisasi, orkestrasi, dan audit.
- Repository menangani akses data; tidak berisi aturan bisnis.
- Operasi multi-tabel menggunakan PostgreSQL transaction/RPC.
- Semua input divalidasi Zod di boundary server.
- `any` dilarang kecuali ada alasan terdokumentasi.
- Tipe database dihasilkan dari Supabase dan diperbarui setelah migration.

### 8.2 Security

- `SUPABASE_SERVICE_ROLE_KEY` hanya di server, tidak pernah di `NEXT_PUBLIC_*`.
- RLS aktif untuk tabel yang terekspos via Supabase Data API.
- Service role hanya dipakai setelah otorisasi eksplisit dan tidak boleh menjadi jalur default.
- Audit log append-only; tidak ada update/delete dari aplikasi.
- QR token acak, di-hash, dienkripsi untuk reprint, dan tidak memuat PII.
- File upload divalidasi MIME, ukuran, dan path; bucket QC private.
- Rate limit untuk login, payment, QR resolve, export, dan AI.
- Tidak ada rahasia, token, atau data pribadi di log.

### 8.3 Data

- UUID untuk primary key.
- `TIMESTAMPTZ` untuk waktu; tampilan `Asia/Jakarta`.
- `BIGINT` rupiah bulat untuk uang.
- `NUMERIC` untuk berat/quantity.
- Soft delete (`is_active=false`) untuk master data yang punya histori.
- Snapshot harga di `order_items`; snapshot checklist di `quality_check_items`.
- Constraint dan index wajib ada di migration, bukan hanya di aplikasi.

### 8.4 UI/UX

- Mobile-first dan responsif di desktop, tablet, smartphone.
- Semua warna, spacing, radius, shadow, dan tipografi memakai token.
- Copy UI berbahasa Indonesia natural sesuai `WRITING_STYLE_GUIDE.md`.
- Fokus keyboard terlihat; touch target minimal 44×44 px.
- Animasi subtle dan menghormati `prefers-reduced-motion`.
- Loading, empty, error, dan success state wajib ada.

### 8.5 Quality

- Setiap perubahan memiliki test yang proporsional dengan risiko.
- Alur kritis (order, harga, pembayaran, stok, QC, workflow, RBAC) wajib punya unit + integration test.
- Perubahan UI kritis wajib dicek di viewport mobile, tablet, desktop.
- Perubahan auth/pembayaran/QR/upload wajib direview `security-engineer`.
- Tidak ada test yang di-skip tanpa tiket dan alasan.

## 9. Global Definition of Done

Pekerjaan dinyatakan selesai hanya jika:

1. Scope sesuai PRD dan acceptance criteria terkait terbukti.
2. Kode mengikuti skill dan dokumen terkait.
3. Otorisasi server dan validasi Zod tersedia.
4. Audit log tersedia untuk operasi penting.
5. Test relevan lulus dan tidak ada regresi.
6. UI responsif, aksesibel, dan copy sesuai panduan.
7. Dokumentasi, ADR, dan `docs/CHANGELOG.md` diperbarui.
8. Tidak ada rahasia, data dummy production, atau business logic di UI.
9. Review arsitektur, keamanan, dan desain selesai sesuai risiko.
10. Handoff note lengkap dengan bukti verifikasi.

## 10. Documentation Map

- `PRD.md` — produk dan scope.
- `AGENTS.md` — kontrak agent.
- `docs/ARCHITECTURE.md` — arsitektur aplikasi.
- `docs/DATABASE.md` — schema, constraint, index, RLS, RPC.
- `docs/API.md` — kontrak API dan error.
- `docs/DESIGN_SYSTEM.md` — token, komponen, layout.
- `docs/TYPOGRAPHY.md` — font dan skala tipografi.
- `docs/ANIMATION_GUIDELINES.md` — motion.
- `docs/WRITING_STYLE_GUIDE.md` — copy dan glossary.
- `docs/AI_ASSISTANT.md` — AI opsional pasca-MVP.
- `docs/SECURITY.md` — keamanan dan threat model.
- `docs/TESTING.md` — strategi dan matriks test.
- `docs/DEVELOPMENT_ROADMAP.md` — fase dan exit criteria.
- `docs/CHANGELOG.md` — riwayat perubahan.
- `docs/adr/` — keputusan arsitektur (dibuat saat ADR pertama).

## 11. Change Management

- Perubahan scope: `product-manager` + update PRD/backlog.
- Perubahan arsitektur/API/schema: ADR + update dokumen + review `system-architect`.
- Perubahan design token: review `design-system-lead` + update `DESIGN_SYSTEM.md`.
- Perubahan keamanan: review `security-engineer` + update `SECURITY.md`.
- Perubahan perilaku: update test, changelog, dan dokumentasi terkait dalam commit/PR yang sama.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
