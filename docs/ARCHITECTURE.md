# Arsitektur LaundryOS

**Status:** Approved  
**Sumber terkait:** `PRD.md`, `AGENTS.md`, `docs/DATABASE.md`, `docs/API.md`, `docs/SECURITY.md`

## 1. Tujuan

Dokumen ini menjelaskan arsitektur aplikasi LaundryOS: batas modul, aliran request, service layer, transaksi, error handling, dan keputusan arsitektur utama. Detail implementasi per domain ada di skill `.agents/skills/laundryos-*/SKILL.md`.

## 2. Batasan Arsitektur

- Single business, single outlet, walk-in customer.
- Tidak ada multi-tenant, akun pelanggan, pickup/delivery, payment gateway otomatis, atau AI pada MVP.
- Next.js App Router + TypeScript + Tailwind + shadcn/ui + Supabase (PostgreSQL, Auth, Storage).
- Semua aturan harga, pembayaran, stok, workflow, QC, dan audit berada di server.
- Semua waktu disimpan UTC (`TIMESTAMPTZ`), ditampilkan `Asia/Jakarta`.
- Semua uang `BIGINT` rupiah bulat.

## 3. Diagram Tingkat Tinggi

```text
Browser (Server/Client Components)
        |
        v
Next.js App Router
  ├── Server Component (baca data via service)
  ├── Server Action (form/mutasi)
  ├── Route Handler /api/v1 (API internal, QR resolve, export, cron)
  └── Middleware (refresh sesi, redirect)
        |
        v
Auth Context + Permission Check + Zod Validation
        |
        v
Service Layer (src/services)
  ├── business rules & orkestrasi
  ├── audit & notifikasi
  └── panggil repository / RPC
        |
        v
Repository / Supabase RPC (src/repositories, supabase/migrations)
        |
        v
PostgreSQL (constraint, RLS, transaction, audit)
        |
        +── Supabase Auth
        +── Supabase Storage (QC photos, logo)
```

## 4. Struktur Modul

```text
src/
├── proxy.ts                 # refresh sesi Supabase + proteksi route (Next.js 16)
├── app/                     # route, layout, page, route handler
│   ├── (auth)/              # login, forgot-password, reset-password, akun-nonaktif
│   ├── (dashboard)/         # dashboard, orders, customers, services, operations,
│   │                        # inventory, finance, employees, quality-control,
│   │                        # reports, notifications, settings, scan
│   ├── auth/callback/       # exchange kode auth / recovery
│   └── api/v1/              # route handler
├── features/<domain>/       # UI domain, form, hooks, server actions, schema
├── components/              # ui, layout, shared
├── services/                # business logic server-only
├── repositories/            # data access
├── lib/                     # supabase, auth, permissions, validations, utils, constants
└── types/                   # database.types, api.types, domain.types
```

### Dependency Rule

```text
app -> features -> services -> repositories -> lib/supabase
components -> lib/utils, lib/constants
```

- `services` tidak boleh mengimpor React/Next UI.
- `repositories` tidak boleh mengimpor `services`.
- `components` tidak boleh mengimpor `lib/supabase/admin`.
- Tidak ada import melingkar.
- Tipe domain dipakai bersama; jangan mendefinisikan ulang tipe di komponen.

## 5. Alur Request

1. **Delivery layer** (Route Handler/Server Action) membuat `AuthContext` dari sesi Supabase.
2. Validasi input dengan Zod.
3. Memanggil service dengan `ctx`.
4. Service memeriksa `requirePermission`, memuat data, memvalidasi aturan bisnis, dan memanggil RPC/repository.
5. RPC menjalankan transaksi, constraint, row lock, history, audit.
6. Service memetakan hasil/error ke DTO atau `AppError`.
7. Delivery layer mengembalikan response envelope atau state form.

Route Handler dan Server Action **wajib** memanggil service yang sama; tidak boleh ada aturan bisnis di delivery layer.

## 6. Service Layer

- Satu operasi bisnis = satu fungsi service publik.
- Contoh: `createOrder`, `recalculateOrder`, `cancelOrder`, `transitionOrderStatus`, `createPayment`, `verifyPayment`, `reversePayment`, `recordInventoryTransaction`, `completeQc`, `updateServicePrice`, `createEmployee`, `updateSettings`.
- `AuthContext` minimal:

```ts
type AuthContext = {
  userId: string;
  role: 'OWNER' | 'ADMIN' | 'OPERATOR';
  permissions: Set<PermissionCode>;
  isActive: boolean;
  ip?: string;
  requestId: string;
};
```

- Service mengembalikan DTO, bukan row database mentah.
- Service tidak menerima `role`, `user_id`, `total_amount`, atau `payment_status` dari body sebagai kebenaran.

## 7. Transaksi & RPC

Supabase JS tidak menyediakan transaksi multi-statement langsung. Operasi multi-tabel memakai PostgreSQL function/RPC yang dijalankan dalam satu transaksi.

| RPC | Fungsi | Lock |
|---|---|---|
| `generate_order_number` | Nomor unik harian `LDR-YYYYMMDD-0001` | advisory lock per tanggal |
| `create_order` | order + items + QR + history + audit | counter/order |
| `recalculate_order` | hitung ulang total, cek overpayment | `orders FOR UPDATE` |
| `transition_order_status` | transisi + gate QC + history + audit + notif | `orders FOR UPDATE` |
| `cancel_order` | cancel beralasan + history + audit | `orders FOR UPDATE` |
| `create_payment` | payment + status + audit (idempotent) | `orders FOR UPDATE` |
| `verify_payment` / `reject_payment` | verifikasi digital + status + audit | payment & order |
| `reverse_payment` | reversal + status + audit | payment & order |
| `record_inventory_transaction` | stok + transaksi + average cost + audit | `inventory_items FOR UPDATE` |
| `complete_qc` | status QC + validasi required + audit | QC & order |
| `dashboard_summary` / `report_*` | agregasi KPI/laporan | read-only |

Aturan RPC:

- `SECURITY DEFINER` hanya bila perlu; `SET search_path = ''`; revoke execute dari `public`; grant terbatas.
- Validasi permission dan ownership di service dan/atau RPC.
- Error constraint dipetakan ke `AppError` domain.
- Audit ditulis dalam transaksi yang sama.

## 8. Error Handling

```ts
class AppError extends Error {
  constructor(
    public code: string,
    public httpStatus: number,
    message: string,
    public fieldErrors?: Record<string, string[]>,
  ) { super(message); }
}
```

- Mapping: validasi `400`, belum login `401`, izin `403`, tidak ditemukan `404`, konflik/duplikat `409`, aturan bisnis `422`, rate limit `429`, internal `500`.
- Jangan membocorkan stack, SQL, nama constraint, atau detail Supabase ke client.
- Log error internal dengan `requestId`, tanpa token/PII.

## 9. Autentikasi & Otorisasi

- Supabase Auth untuk login/logout/reset password/sesi.
- `profiles` menyimpan role dan status aktif; permission dari `roles`/`permissions`/`role_permissions`.
- `requirePermission(ctx, code)` di service; RLS untuk pertahanan database.
- Permission codes dan matrix: lihat `.agents/skills/laundryos-auth-rbac/SKILL.md`.
- Karyawan dibuat OWNER via Supabase Admin API server-only; tidak ada signup publik.

## 10. Konfigurasi Bisnis

`business_settings` key-value JSONB dengan default dan validasi Zod. Detail key: lihat `.agents/skills/laundryos-administration/SKILL.md`. Service `getSettings()` menggabungkan default + override dan di-cache per request. Tidak ada hardcode nama bisnis, due date, format nomor, atau checklist QC.

## 11. Definisi Metrik Keuangan

| Metrik | Definisi |
|---|---|
| Revenue | `SUM(total_amount)` order non-cancelled dengan `order_date` dalam periode. |
| Cash received | Pembayaran `VERIFIED` dengan `received_at` dalam periode dikurangi reversal dengan `processed_at` dalam periode. |
| Outstanding receivables | Per akhir periode: `SUM(GREATEST(total_amount - net_paid_as_of_end, 0))` untuk order non-cancelled sampai akhir periode. |
| Expenses | `SUM(amount)` expense `ACTIVE` dengan `expense_date` dalam periode. |
| Gross profit estimate | Revenue - biaya `USAGE`/`WASTE` inventory dalam periode. |
| Net profit estimate | Revenue - Expenses. |

Catatan: MVP bukan double-entry accounting. Perubahan definisi wajib ADR.

## 12. Background Jobs

- Cron route dilindungi `CRON_SECRET`.
- Job notifikasi due soon/overdue/unpaid, low stock, cleanup `idempotency_keys` kedaluwarsa, dan backup verification.
- Idempotent dan mencatat hasil.
- Detail: `.agents/skills/laundryos-devops/SKILL.md`.

## 13. Architecture Decision Records (Index)

| ADR | Keputusan | Status |
|---|---|---|
| ADR-001 | Modular monolith Next.js + service layer | Accepted |
| ADR-002 | RPC PostgreSQL untuk transaksi multi-tabel | Accepted |
| ADR-003 | QR token acak: hash untuk lookup, ciphertext untuk reprint | Accepted |
| ADR-004 | Kolom cancel pada `expenses` | Accepted |
| ADR-005 | Snapshot required + foto/damage/stain pada QC | Accepted |
| ADR-006 | Tabel `idempotency_keys` untuk operasi sensitif | Accepted |
| ADR-007 | `business_settings` bertipe dengan default; IDR tetap | Accepted |
| ADR-008 | AI Assistant opsional pasca-MVP di balik feature flag | Accepted |
| [ADR-0001](adr/0001-rpc-transaksional-dan-snapshot-pricing.md) | RPC transaksional Fase 2, snapshot pricing, koreksi & idempotency | Accepted |
| [ADR-0002](adr/0002-render-qr-nota-dengan-qrcode.md) | Render QR nota di server dengan library `qrcode` | Accepted |
| [ADR-0003](adr/0003-workflow-qc-gate-dan-siklus-qr.md) | Workflow transaksional, QC gate di database, siklus QR, dan notifikasi internal Fase 3 | Accepted |
| [ADR-0004](adr/0004-keuangan-dan-inventaris-fase-4.md) | Siklus pembayaran, reversal append-only, pengeluaran, dan inventaris transaksional Fase 4 | Accepted |
| [ADR-0005](adr/0005-agregasi-laporan-dan-ekspor-fase-5.md) | Agregasi laporan satu sumber, ekspor PDF/XLSX, chart, dan audit viewer Fase 5 | Accepted |
| [ADR-0006](adr/0006-administrasi-karyawan-settings-dan-hardening-fase-6.md) | Administrasi karyawan, business settings bertipe, cron `service_role`, dan hardening keamanan Fase 6 | Accepted |

ADR lengkap tersedia di `docs/adr/`.

## 14. Keputusan Teknis Penting

- Harga item pesanan selalu snapshot; service price change tidak menyentuh order historis.
- Berat aktual menggantikan estimasi untuk billing; RECEIVED -> SORTING untuk order kiloan mensyaratkan `actual_weight`.
- QC gate berlaku untuk PACKAGING, READY_FOR_PICKUP, dan COMPLETED.
- Payment status dihitung server dari pembayaran verified dan reversal.
- Audit log append-only; tidak ada update/delete dari aplikasi.
- Semua export dan dashboard memakai fungsi agregasi yang sama.

## 15. Referensi

- `docs/DATABASE.md`
- `docs/API.md`
- `docs/SECURITY.md`
- `docs/TESTING.md`
- Skill: `laundryos-architecture`, `laundryos-database`, `laundryos-api`, `laundryos-auth-rbac`, `laundryos-security`.
