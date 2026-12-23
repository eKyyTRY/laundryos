---
name: laundryos-responsive-layout
description: Standar layout responsif LaundryOS untuk mobile-first, breakpoint, sidebar/drawer, tabel, form, dashboard, touch target, dan alur kerja di ponsel.
---

# LaundryOS Responsive Layout

## Skill Name

`laundryos-responsive-layout`

## Description

Skill ini mengatur perilaku layout LaundryOS di berbagai ukuran layar: navigasi, sidebar, topbar, grid, tabel, form, dialog, scanner, dan aksi mobile.

## Purpose

Memastikan semua halaman inti dapat digunakan di desktop, tablet, dan smartphone tanpa memerlukan interaksi desktop-only (AC-013).

## Project Context

Pengguna di outlet sering memakai ponsel/tablet untuk scan QR, update tahapan, QC, dan menerima pesanan. Desktop dipakai owner/admin untuk laporan dan pengelolaan. Pendekatan: mobile-first, progressive enhancement.

## Scope and Responsibilities

Mencakup:

- Breakpoint dan grid.
- Navigasi mobile/desktop.
- Perilaku tabel/form/dialog/dashboard.
- Touch target dan safe area.
- Scanner dan print.
- Pola aksi sticky.

Tidak mencakup token warna/tipografi atau aksesibilitas umum.

## Core Principles

1. **Mobile-first** — desain untuk 360px dulu, lalu enhance ke atas.
2. **No desktop-only** — alur inti selesai di ponsel.
3. **Thumb-friendly** — aksi utama dalam jangkauan, target 44px.
4. **No page horizontal scroll** — hanya container tabel yang boleh scroll.
5. **Content priority** — sembunyikan informasi sekunder, bukan aksi penting.
6. **Consistent patterns** — satu pola navigasi mobile di semua halaman.
7. **Test on real widths** — 360, 390, 768, 1024, 1280, 1440.

## Technical Standards

### Breakpoint

| Nama | Lebar | Layout |
|---|---|---|
| `base` | < 640 | Mobile: drawer nav, 1 kolom |
| `sm` | >= 640 | Tablet kecil: 1–2 kolom |
| `md` | >= 768 | Tablet: sidebar collapsed/drawer, 2 kolom |
| `lg` | >= 1024 | Desktop: sidebar 256px, 2–4 kolom |
| `xl` | >= 1280 | Desktop lebar |
| `2xl` | >= 1536 | Maksimum konten 1440px |

### Navigasi

- Desktop `>= lg`: sidebar tetap 256px, dapat di-collapse ke 72px; topbar 64px; breadcrumb.
- Tablet/mobile `< lg`: sidebar menjadi Drawer/Sheet dari kiri; tombol menu di topbar; overlay menutup saat klik luar/Esc; fokus dikelola.
- Topbar mobile: menu, judul singkat, notifikasi, avatar/menu pengguna; jangan penuh ikon.
- Bottom navigation tidak dipakai kecuali keputusan produk baru; hindari dua navigasi utama.
- Halaman scan QR: full-width, kamera besar, tombol tutup jelas.

### Tabel

- Desktop: tabel penuh dengan header sticky, pagination.
- Mobile: pilih salah satu pola konsisten per halaman:
  - Kartu ringkas dengan 3–5 field penting + aksi; atau
  - Scroll horizontal dalam container dengan kolom pertama sticky.
- Jangan mengecilkan font tabel di bawah 12px.
- Kolom aksi tetap dapat dijangkau; hindari menu tersembunyi tanpa label.
- Pagination mobile: tombol sebelumnya/berikutnya + informasi halaman.

### Form

- Mobile: 1 kolom, label di atas, input 16px, tombol submit full-width atau sticky di bawah.
- Desktop: 2 kolom untuk field pendek; field panjang full-width.
- Action bar sticky mobile dengan safe-area padding; tombol utama tidak tertutup keyboard.
- Date picker dan select harus nyaman di layar sentuh.
- Form panjang (order, QC) dipecah section dengan ringkasan; jangan memaksa scroll sangat panjang tanpa navigasi.

### Dashboard & Laporan

- KPI grid: 1 kolom < 640, 2 kolom >= 640, 4 kolom >= 1280.
- Chart: tinggi minimal 220px mobile, 280px desktop; label sumbu tidak bertabrakan; scroll horizontal untuk banyak seri atau aggregate.
- Filter laporan di mobile: tombol "Filter" membuka Sheet; tampilkan chip filter aktif.
- Export PDF/XLSX tetap tersedia di mobile; hasil diunduh, bukan preview berat.

### Dialog, Drawer, Toast

- Dialog kecil di desktop; di mobile menjadi Sheet full-width dari bawah untuk form panjang.
- Toast muncul di atas/bawah yang tidak menutupi action bar.
- Konfirmasi destruktif tetap dapat dijangkau satu tangan.

### Touch & Safe Area

- Target sentuh minimal 44×44px untuk tombol/input di mobile.
- Jarak antar target minimal 8px.
- Gunakan `env(safe-area-inset-bottom)` untuk action bar.
- Jangan mengandalkan hover; semua aksi tersedia via tap/fokus.
- Cegah zoom iOS pada input dengan font 16px.

## Implementation Guidelines

- Gunakan Tailwind breakpoint `sm/md/lg/xl/2xl`; jangan membuat breakpoint custom tanpa token.
- Layout dashboard: CSS grid/flex; `min-w-0` pada item grid agar tabel tidak meluap.
- Gunakan container `overflow-x-auto` untuk tabel; jangan `overflow-hidden` yang memotong aksi.
- Drawer mobile memakai komponen Sheet shadcn/ui.
- Gunakan `useMediaQuery` hanya untuk perilaku yang tidak bisa CSS; default CSS.
- Halaman print (`/orders/:id/receipt`) memiliki CSS `@media print` yang menyembunyikan navigasi.
- Scanner kamera memakai rasio responsif, tombol besar, dan fallback input manual.
- Uji dengan keyboard virtual mobile dan orientasi landscape.

## Business Rules

- AC-013: semua halaman inti usable di desktop, tablet, smartphone.
- Alur order, scan QR, workflow, QC, payment, dan laporan harus selesai di ponsel.
- Aksi finansial kritis tetap memerlukan konfirmasi yang jelas di mobile.
- Informasi yang disembunyikan di mobile tidak boleh menghilangkan data penting untuk keputusan.

## Security Considerations

Tidak ada risiko langsung. Pastikan sheet/drawer mobile tidak membocorkan data di background saat terbuka (overlay) dan logout tetap mudah diakses.

## Performance Considerations

- Hindari merender tabel desktop dan kartu mobile sekaligus; pilih berdasarkan breakpoint/CSS atau satu markup adaptif.
- Lazy-load scanner/chart.
- Gambar/logo responsif; jangan memuat gambar besar untuk thumbnail.
- Kurangi animasi di perangkat lemah.

## Accessibility Considerations

- Layout mobile tidak boleh mengubah urutan fokus secara membingungkan.
- Drawer memiliki focus trap dan tombol tutup berlabel.
- Target sentuh memenuhi WCAG 2.2.
- Reflow 320px tanpa scroll horizontal halaman.
- Tabel yang di-scroll horizontal dapat diakses keyboard dan memiliki petunjuk.

## Anti-Patterns

- Tabel desktop di-shrink menjadi teks 10px di mobile.
- Menyembunyikan aksi penting di mobile.
- Hanya mengandalkan hover.
- Sidebar tetap lebar di tablet.
- Form 2 kolom sempit di ponsel.
- Dialog besar terpotong di layar kecil.
- Tombol < 44px.
- Scroll horizontal pada seluruh halaman.
- Dua navigasi utama (sidebar + bottom nav) tanpa alasan.

## Required Workflow

1. Tentukan halaman dan alur pengguna utama di mobile.
2. Rancang layout mobile-first, lalu tablet/desktop.
3. Implementasi dengan breakpoint/token.
4. Uji 360, 390, 768, 1024, 1280, 1440 dan orientasi.
5. Uji keyboard/touch dan zoom.
6. Update dokumentasi bila pola baru.

## Testing Requirements

- E2E/viewport check untuk halaman utama di 360/390/768/1024/1280.
- Alur inti di mobile: login, buat order, scan, workflow, QC, payment, laporan.
- Tidak ada horizontal scroll halaman (kecuali container tabel).
- Touch target check.
- Screenshot regression.
- Landscape dan safe area.

## Acceptance Criteria

- AC-013 terpenuhi.
- Semua halaman inti berfungsi di 360px ke atas.
- Tidak ada konten/aksi terpotong.
- Navigasi mobile konsisten.
- Target sentuh dan keterbacaan terpenuhi.
- Review desain/QA selesai.

## Deliverables

- Layout responsif, navigasi mobile, tabel/form adaptif.
- Test viewport/screenshot.
- Update `docs/DESIGN_SYSTEM.md`.

## Definition of Done

- Test viewport lulus.
- Tidak ada horizontal scroll halaman.
- Alur inti mobile selesai.
- Dokumen dan changelog diperbarui.

## Related Skills

`laundryos-design-system`, `laundryos-accessibility`, `laundryos-frontend-architecture`, `laundryos-qr-receipt`, `laundryos-testing`.
