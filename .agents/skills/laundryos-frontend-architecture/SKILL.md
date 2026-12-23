---
name: laundryos-frontend-architecture
description: Standar frontend LaundryOS berbasis Next.js App Router untuk server/client boundary, data fetching, form, tabel, chart, QR scanner, state, dan performa UI.
---

# LaundryOS Frontend Architecture

## Skill Name

`laundryos-frontend-architecture`

## Description

Skill ini mengatur struktur dan pola frontend LaundryOS: route group, layout, Server/Client Component, data fetching, form, tabel, chart, QR scanner, loading/error/empty state, dan integrasi dengan service layer.

## Purpose

Membangun UI yang cepat, konsisten, aman, mudah diuji, dan tidak menduplikasi business logic backend.

## Project Context

Next.js App Router + React + TypeScript + Tailwind + shadcn/ui + Lucide + React Hook Form + Zod + TanStack Table + Recharts. UI berbahasa Indonesia. Pengguna utama: owner, admin/kasir, operator. Perangkat: desktop, tablet, smartphone.

## Scope and Responsibilities

Mencakup:

- Struktur `src/app`, `src/features`, `src/components`.
- Server Component default; Client Component untuk interaksi.
- Data fetching server-side, streaming/loading, error boundary.
- Form, validasi, error mapping, optimistic update yang aman.
- Tabel server-side, filter URL state, pagination.
- Chart dan QR scanner lazy-loaded.
- State management minimal (server state + URL state + local state).

Tidak mencakup visual token (`laundryos-design-system`) atau aturan bisnis.

## Core Principles

1. **Server-first** — ambil data di Server Component/service; client hanya untuk interaksi.
2. **No business logic in UI** — harga, total, status, permission, dan validasi bisnis berasal dari server.
3. **URL is state** — filter, pencarian, halaman, sort disimpan di query string agar dapat di-bookmark/di-share.
4. **Progressive disclosure** — tampilkan informasi penting dulu; detail di sheet/dialog.
5. **Every state designed** — loading, empty, error, success, unauthorized.
6. **Accessible by default** — gunakan komponen shadcn/ui yang mendukung keyboard/focus.
7. **Performance budget** — kurangi JS client, lazy-load yang berat, optimalkan font/gambar.

## Technical Standards

### Struktur

```text
src/app/(auth)/login|forgot-password
src/app/(dashboard)/dashboard|orders|customers|services|operations|inventory|
  finance|employees|quality-control|reports|notifications|settings|scan
src/app/api/v1/...
src/features/<domain>/components|hooks|actions|schemas|utils
src/components/ui|layout|shared
```

- `layout.tsx` dashboard memeriksa sesi + profil aktif dan merender sidebar/topbar.
- Page adalah Server Component; jangan menandai seluruh page `'use client'`.
- Client Component ditempatkan sedekat mungkin dengan interaksi; beri `'use client'` hanya pada file yang perlu.
- Jangan mengimpor `lib/supabase/admin.ts` atau service server-only ke client.

### Data Fetching

- Server Component memanggil service/DTO langsung; Route Handler dipakai untuk client mutation/scan/export atau integrasi.
- Jangan fetch API internal dari Server Component melalui HTTP loopback; panggil service.
- Gunakan `Promise.all` untuk query independen; hindari waterfall.
- Gunakan `loading.tsx`/Suspense untuk bagian berat; error boundary per segmen.
- Setelah mutasi, `revalidatePath`/`revalidateTag` yang tepat dan/atau `router.refresh()`.
- Data finansial dan operasional tidak boleh di-cache lintas user; gunakan dynamic rendering/no-store sesuai Next versi.

### Form

- React Hook Form + `zodResolver`; schema Zod di `features/<domain>/schemas` dipakai juga di server.
- Form default: label di atas input, helper text, error di bawah field dengan `aria-describedby`.
- Server Action mengembalikan `{ success, message, fieldErrors?, data? }`; jangan melempar error mentah ke UI.
- Tombol submit menampilkan loading dan mencegah double submit; untuk pembayaran gunakan Idempotency-Key dari client/server action.
- Setelah sukses: toast + redirect/refresh; setelah gagal: fokus ke field error pertama.
- Form panjang dipecah menjadi section; mobile satu kolom, desktop dua kolom bila relevan.

### Tabel

- TanStack Table untuk data table; data berasal dari server dengan pagination/sort/filter.
- Jangan fetch semua data lalu filter di client untuk tabel besar.
- Kolom angka rata kanan, `tabular-nums`; aksi di kolom terakhir.
- Mobile: tampilkan kartu ringkas atau scroll horizontal dengan kolom penting sticky; jangan mengecilkan teks di bawah 12px.
- Empty state, loading skeleton, error state, dan bulk action (jika ada) dirancang.
- Selection/bulk action tidak boleh mengubah data tanpa konfirmasi.

### Chart & QR

- Recharts diimpor dinamis (`next/dynamic`) dengan `ssr: false` hanya di Client Component; skeleton saat memuat.
- Data chart sudah teragregasi dari server.
- QR scanner diimpor dinamis; minta izin kamera saat dibutuhkan; fallback input manual.
- Halaman cetak/nota memakai route khusus tanpa sidebar.

### State

- Hindari global state untuk data server; gunakan server state.
- URL state untuk filter/pagination.
- Local state untuk dialog/dropdown/input.
- Optimistic update hanya untuk aksi reversibel dan aman; status pembayaran/stok tidak boleh optimistic sebagai kebenaran.

## Implementation Guidelines

- Buat komponen shared di `components/shared` untuk `PageHeader`, `StatCard`, `DataTable`, `EmptyState`, `ErrorState`, `ConfirmDialog`, `StatusBadge`.
- `StatusBadge` memetakan status ke token warna + teks; jangan hardcode warna di halaman.
- Gunakan `next/link` untuk navigasi; prefetch wajar.
- Gambar memakai `next/image`; logo/QR/icon dioptimalkan.
- Tanggal/angka diformat via util `formatCurrency`, `formatDate`, `formatDateTime` dengan timezone `Asia/Jakarta`.
- Error boundary menampilkan pesan ramah + tombol coba lagi; jangan membocorkan stack di production.
- Route `/scan/qr` ada di dashboard layout (butuh login), bukan publik.
- Halaman `/finance`, `/employees`, `/settings`, `/audit` memeriksa permission di server dan redirect/403.

## Business Rules

- UI tidak menghitung total/diskon/status final; tampilkan hasil server.
- Operator tidak melihat data pembayaran/finansial; field difilter server dan UI.
- Aksi cancel/reverse/override hanya tampil untuk role berizin; server tetap menolak.
- Setelah pembayaran/verifikasi, data order dan dashboard harus di-refresh.
- Nota dan QR mengikuti skill `laundryos-qr-receipt`.

## Security Considerations

- Jangan menaruh service role key, token QR, atau data sensitif di client bundle/console/localStorage.
- Jangan memakai `dangerouslySetInnerHTML` untuk catatan pengguna.
- Tampilkan error server yang sudah dipetakan; jangan menampilkan pesan SQL.
- Link eksternal memakai `rel="noopener noreferrer"`.
- Halaman scan memakai `Referrer-Policy: no-referrer`; token tidak ditampilkan di UI lebih dari perlu.
- Upload file melalui server; jangan langsung ke bucket public.

## Performance Considerations

- Minimalkan `'use client'`; pisahkan bagian interaktif.
- Lazy-load Recharts, QR scanner, PDF preview, dialog berat.
- Gunakan font `next/font` dan gambar `next/image`.
- Skeleton mencegah layout shift; reserve ukuran chart/tabel.
- Hindari library tanggal besar; gunakan `Intl` atau util ringan.
- Ukur LCP/INP/CLS di halaman dashboard/orders; target LCP < 2.5s, INP < 200ms, CLS < 0.1 pada koneksi wajar.

## Accessibility Considerations

- Gunakan landmark (`main`, `nav`, `header`), heading hierarkis, skip link.
- Fokus terlihat; dialog mengunci fokus dan mengembalikan fokus saat tutup.
- Form error diumumkan; toast penting memakai `aria-live`.
- Tabel memiliki caption/heading; tombol ikon memiliki `aria-label`.
- Detail ada di `laundryos-accessibility`.

## Anti-Patterns

- Seluruh aplikasi `'use client'`.
- Fetch API internal dari Server Component.
- Menghitung total di React.
- Menyimpan filter di state global tanpa URL.
- Tabel memuat semua data.
- Chart/scanner diimpor statis di semua halaman.
- `any`, `@ts-ignore`, atau `eslint-disable` tanpa alasan.
- Menampilkan stack trace/SQL ke pengguna.
- Duplikasi komponen tabel/form per halaman.

## Required Workflow

1. Tentukan route, data yang dibutuhkan, dan permission.
2. Rancang Server Component + batas Client Component.
3. Implementasi form/tabel/chart dengan komponen shared.
4. Tambahkan loading/empty/error/unauthorized state.
5. Uji responsive, keyboard, dan performa.
6. Update dokumentasi UI/changelog.

## Testing Requirements

- Unit/component test untuk form validation, StatusBadge, DataTable, EmptyState.
- E2E untuk alur kritis: login, order, scan, workflow, QC, payment, report.
- Test role: menu dan halaman terlarang.
- Test responsive di 360px, 768px, 1280px.
- Test loading/error/empty state.
- axe/accessibility check untuk halaman utama.

## Acceptance Criteria

- AC-013 terpenuhi.
- Halaman utama usable di mobile/tablet/desktop.
- Tidak ada business logic di UI.
- Form error terpetakan dan dapat diakses.
- Loading/empty/error state tersedia.
- Bundle dan performa sesuai budget.

## Deliverables

- Halaman, komponen shared, form, tabel, chart, scanner.
- Test komponen/E2E.
- Dokumentasi arsitektur frontend.

## Definition of Done

- Tidak ada pelanggaran batas server/client.
- UI lulus review desain, aksesibilitas, dan QA.
- Performa terukur.
- Dokumen dan changelog diperbarui.

## Related Skills

`laundryos-design-system`, `laundryos-responsive-layout`, `laundryos-accessibility`, `laundryos-animation-interaction`, `laundryos-performance`, `laundryos-api`.
