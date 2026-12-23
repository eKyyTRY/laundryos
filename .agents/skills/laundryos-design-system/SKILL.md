---
name: laundryos-design-system
description: Design system LaundryOS untuk identitas visual, token warna light/dark, spacing, layout, komponen reusable, status pesanan, dan konsistensi UI.
---

# LaundryOS Design System

## Skill Name

`laundryos-design-system`

## Description

Skill ini mendefinisikan identitas visual, design token, layout, komponen, dan aturan penggunaan UI LaundryOS agar seluruh halaman terasa satu produk: modern, profesional, minimalis, bersih, dan berorientasi bisnis.

## Purpose

Menjadi sumber tunggal keputusan visual dan komponen. Mencegah styling acak, duplikasi komponen, dan inkonsistensi antar-halaman.

## Project Context

LaundryOS adalah alat kerja operasional laundry. Pengguna sering bekerja cepat di outlet, kadang di layar kecil. Prioritas: keterbacaan, kejelasan status, efisiensi input, dan kepercayaan pada angka. Warna utama Deep Emerald, latar off-white, surface putih, teks dark charcoal.

## Scope and Responsibilities

Mencakup:

- Brand personality dan prinsip visual.
- Token warna, radius, shadow, spacing, layout, breakpoint.
- Tipografi (detail di `laundryos-typography`).
- Komponen UI reusable dan status.
- Warna status pesanan.
- Light/dark mode.
- Aturan komposisi halaman dan tabel.

Tidak mencakup motion detail (`laundryos-animation-interaction`) atau copy (`laundryos-ux-writing`).

## Core Principles

1. **Clarity over decoration** — UI membantu kerja, bukan menarik perhatian ke diri sendiri.
2. **Calm confidence** — hijau tua yang tenang, banyak ruang putih, aksen terbatas.
3. **One primary action per view** — hindari banyak tombol dominan.
4. **Status is obvious** — badge status selalu teks + warna token.
5. **Numbers are first-class** — angka rata kanan, tabular, satuan jelas.
6. **Tokens only** — tidak ada hex/px acak di komponen.
7. **Consistent density** — tabel rapat namun nyaman; touch target minimal 44px.

## Technical Standards

### Brand

- Personality: terpercaya, rapi, efisien, bersahabat, profesional.
- Positioning: sistem operasional bisnis laundry, bukan aplikasi konsumen.
- Visual direction: Deep Emerald + off-white, flat dengan border halus, shadow minimal, sudut lembut (8–12px), ikon Lucide 16/20/24px.

### Color Tokens — Light

| Token | Nilai | Penggunaan |
|---|---|---|
| `--background` | `#F6F8F6` | Latar aplikasi |
| `--foreground` | `#17211C` | Teks utama |
| `--surface` | `#FFFFFF` | Card, dialog, tabel |
| `--surface-muted` | `#EEF3F0` | Header tabel, section muted |
| `--surface-subtle` | `#F3F6F4` | Hover lembut, input disabled |
| `--border` | `#D9E2DD` | Border default |
| `--border-strong` | `#B9C8C0` | Border input fokus/kuat |
| `--primary` | `#0F5C45` | Aksi utama, brand |
| `--primary-hover` | `#0B4A37` | Hover primary |
| `--primary-foreground` | `#FFFFFF` | Teks di atas primary |
| `--secondary` | `#DDF1E7` | Soft green background |
| `--secondary-foreground` | `#0B4A37` | Teks di atas secondary |
| `--accent` | `#2F8F6B` | Aksen, focus ring |
| `--muted-foreground` | `#5F6F67` | Teks sekunder |
| `--success` | `#15803D` | Sukses |
| `--success-soft` | `#DCFCE7` | Background sukses |
| `--success-soft-foreground` | `#166534` | Teks sukses |
| `--warning` | `#B45309` | Peringatan |
| `--warning-soft` | `#FEF3C7` | Background peringatan |
| `--warning-soft-foreground` | `#92400E` | Teks peringatan |
| `--danger` | `#B91C1C` | Bahaya |
| `--danger-soft` | `#FEE2E2` | Background bahaya |
| `--danger-soft-foreground` | `#991B1B` | Teks bahaya |
| `--info` | `#1D4ED8` | Informasi |
| `--info-soft` | `#DBEAFE` | Background informasi |
| `--info-soft-foreground` | `#1E40AF` | Teks informasi |
| `--ring` | `#2F8F6B` | Focus ring |

### Color Tokens — Dark

| Token | Nilai |
|---|---|
| `--background` | `#0A110E` |
| `--foreground` | `#EAF2ED` |
| `--surface` | `#101A15` |
| `--surface-muted` | `#16231C` |
| `--surface-subtle` | `#121D18` |
| `--border` | `#24362D` |
| `--border-strong` | `#345043` |
| `--primary` | `#3DB88A` |
| `--primary-hover` | `#55C99E` |
| `--primary-foreground` | `#041B13` |
| `--secondary` | `#17362A` |
| `--secondary-foreground` | `#C9F2DF` |
| `--accent` | `#55C99E` |
| `--muted-foreground` | `#9FB2A8` |
| `--success` | `#4ADE80` |
| `--warning` | `#FBBF24` |
| `--danger` | `#F87171` |
| `--info` | `#60A5FA` |

- Implementasi sebagai CSS variables di `globals.css` dan mapping Tailwind/shadcn.
- Dark mode memakai class `.dark` pada `<html>`; default light. Toggle tema (jika ditampilkan) harus accessible dan menyimpan preferensi; jangan memaksa dark untuk semua pengguna.
- Kontras teks utama minimal 4.5:1; teks besar minimal 3:1. Warna soft hanya untuk background badge, bukan teks di atas background terang tanpa pengecekan.

### Status Pesanan

| Status | Light bg / text | Dark bg / text |
|---|---|---|
| `RECEIVED` | `#DBEAFE` / `#1E40AF` | `#172554` / `#93C5FD` |
| `SORTING` | `#E2E8F0` / `#334155` | `#1E293B` / `#CBD5E1` |
| `WASHING` | `#CFFAFE` / `#155E75` | `#083344` / `#67E8F9` |
| `DRYING` | `#FFEDD5` / `#9A3412` | `#431407` / `#FDBA74` |
| `IRONING` | `#F3E8FF` / `#6B21A8` | `#3B0764` / `#D8B4FE` |
| `QUALITY_CONTROL` | `#FEF3C7` / `#92400E` | `#451A03` / `#FCD34D` |
| `PACKAGING` | `#CCFBF1` / `#115E59` | `#042F2E` / `#5EEAD4` |
| `READY_FOR_PICKUP` | `#DCFCE7` / `#166534` | `#052E16` / `#86EFAC` |
| `COMPLETED` | `#065F46` / `#ECFDF5` | `#A7F3D0` / `#064E3B` |
| `CANCELLED` | `#FEE2E2` / `#991B1B` | `#450A0A` / `#FCA5A5` |

- `StatusBadge` selalu menampilkan label Indonesia (lihat glossary), teks, dan titik/ikon opsional.
- Jangan memakai warna status untuk elemen non-status.

### Spacing, Radius, Shadow

- Spacing scale 4px: `1=4, 2=8, 3=12, 4=16, 5=20, 6=24, 8=32, 10=40, 12=48, 16=64`.
- Radius: `sm=6px`, `md=8px`, `lg=10px`, `xl=14px`, `2xl=18px`, `full=9999px`. Card default `lg`/`xl`; input/button `md`.
- Shadow: `xs=0 1px 2px rgb(16 32 24 / 0.05)`, `sm=0 1px 3px rgb(16 32 24 / 0.08)`, `md=0 8px 24px rgb(16 32 24 / 0.08)`. Dark mode mengurangi opacity/ganti border.
- Hindari shadow besar pada tabel; gunakan border.

### Layout

- Container maksimum 1440px; konten utama padding 24px desktop, 16px tablet/mobile.
- Sidebar desktop 256px, collapsed 72px; topbar 64px; breadcrumb di bawah topbar.
- Breakpoint: `sm=640`, `md=768`, `lg=1024`, `xl=1280`, `2xl=1536`.
- Grid KPI: 1 kolom mobile, 2 tablet, 4 desktop.
- Form: 1 kolom mobile; 2 kolom desktop untuk field pendek; field panjang full width; action bar sticky di mobile bila form panjang.
- Tabel: tinggi baris 44px desktop, 48px mobile; header 40px; font 13–14px.

## Implementation Guidelines

- Gunakan shadcn/ui sebagai basis; kustomisasi lewat token dan variant, bukan menyalin komponen.
- Daftar komponen wajib: Button, Input, Select, Textarea, Checkbox, Radio, Switch, Dialog, Drawer/Sheet, Dropdown, Tooltip, Popover, Tabs, Badge, Alert, Toast/Sonner, Skeleton, EmptyState, ErrorState, DataTable, Pagination, DatePicker, SearchInput, StatCard, PageHeader, Breadcrumb, ConfirmDialog, StatusBadge, QRScanner, Receipt.
- Varian Button: `primary`, `secondary`, `outline`, `ghost`, `danger`, `link`; ukuran `sm=32/36`, `md=40`, `lg=44`; mobile touch target minimal 44px.
- Input state: default, hover, focus-visible (ring 2px + offset), invalid (danger border + error text), disabled, read-only.
- Dialog untuk konfirmasi/aksi singkat; Drawer/Sheet untuk detail/edit di mobile; jangan menumpuk dialog.
- Toast untuk feedback singkat; error kritis juga tampil inline.
- Empty state: ikon/ilustrasi sederhana, judul, penjelasan, CTA.
- Jangan membuat komponen baru jika varian komponen yang ada cukup.
- Semua komponen mendukung `className` terkontrol dan `forwardRef` bila perlu.

## Business Rules

- Warna status mengikuti tabel di atas.
- Label status, tombol, dan istilah mengikuti `WRITING_STYLE_GUIDE.md`.
- Aksi destruktif (cancel, reverse, nonaktifkan) memakai varian danger + konfirmasi.
- Data finansial penting (total, sisa tagihan) ditampilkan menonjol dengan `tabular-nums`.
- Mode gelap tidak boleh mengubah makna warna status.

## Security Considerations

- Jangan menampilkan data sensitif di tooltip/toast.
- Konten pengguna dirender sebagai teks; jangan sisipkan HTML.
- Logo bisnis divalidasi; SVG ditolak untuk upload pengguna.
- Tautan eksternal aman.

## Performance Considerations

- Gunakan token CSS, bukan runtime CSS-in-JS berat.
- Ikon diimpor per ikon dari `lucide-react`, bukan seluruh paket.
- Komponen berat (DataTable, chart, scanner) di-lazy-load bila tidak selalu tampil.
- Hindari animasi box-shadow/filter yang mahal.

## Accessibility Considerations

- Kontras minimal 4.5:1 untuk teks; fokus terlihat di semua latar.
- Jangan mengandalkan warna saja untuk status/error; sertakan teks/ikon.
- Target sentuh minimal 44×44px di mobile.
- Semua komponen shadcn/ui diuji keyboard dan screen reader.
- Detail di `laundryos-accessibility`.

## Anti-Patterns

- Hex warna langsung di komponen.
- Terlalu banyak warna aksen/shadows.
- Tombol utama lebih dari satu per layar.
- Tabel dengan font < 12px atau tombol ikon tanpa label.
- Card di dalam card berlapis tanpa alasan.
- Komponen duplikat (mis. tiga versi tombol).
- Dark mode dengan kontras rendah atau warna status berubah makna.
- Animasi dekoratif berlebihan.

## Required Workflow

1. Cek apakah token/komponen sudah ada.
2. Tentukan komposisi dan state (loading/empty/error/disabled).
3. Implementasi memakai token + komponen shadcn/ui.
4. Review light/dark, mobile/desktop, kontras.
5. Tambahkan test/visual check.
6. Update `docs/DESIGN_SYSTEM.md` bila token/komponen berubah.

## Testing Requirements

- Visual check komponen di light/dark dan 360/768/1280px.
- Kontras otomatis (axe) untuk halaman utama.
- Keyboard test untuk dialog, dropdown, tabs, tabel.
- Snapshot/component test untuk StatusBadge, Button, EmptyState, ConfirmDialog.
- Regression visual untuk perubahan token.

## Acceptance Criteria

- Semua halaman memakai token dan komponen yang sama.
- Status pesanan sesuai tabel warna + label.
- Tidak ada komponen duplikat.
- Kontras dan fokus lulus.
- Light/dark konsisten.
- Review `design-system-lead` disetujui.

## Deliverables

- Token CSS/Tailwind, komponen UI, dokumentasi design system.
- StatusBadge dan komponen shared.
- Test/visual check.

## Definition of Done

- Token terdokumentasi dan dipakai konsisten.
- Komponen wajib tersedia dengan state lengkap.
- Review desain dan aksesibilitas selesai.
- `docs/DESIGN_SYSTEM.md` sinkron.

## Related Skills

`laundryos-typography`, `laundryos-animation-interaction`, `laundryos-ux-writing`, `laundryos-accessibility`, `laundryos-responsive-layout`, `laundryos-frontend-architecture`.
