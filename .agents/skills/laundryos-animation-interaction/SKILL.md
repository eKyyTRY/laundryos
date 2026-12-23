---
name: laundryos-animation-interaction
description: Panduan motion LaundryOS untuk durasi, easing, transisi komponen, feedback, loading, reduced motion, dan micro-interaction yang subtle serta tidak mengganggu operasional.
---

# LaundryOS Animation & Interaction

## Skill Name

`laundryos-animation-interaction`

## Description

Skill ini mengatur animasi dan interaksi LaundryOS: transisi halaman, sidebar, dialog, drawer, dropdown, hover, feedback tombol, loading, skeleton, toast, tab, tabel, chart, status, form validation, dan empty state.

## Purpose

Memberi umpan balik yang jelas dan terasa halus tanpa memperlambat pekerjaan operasional atau mengalihkan perhatian dari data.

## Project Context

Pengguna bekerja cepat di outlet, sering di ponsel/tablet. Animasi harus mendukung pemahaman perubahan state, bukan dekorasi. Stack: Tailwind CSS, shadcn/ui, CSS transition; Motion hanya jika kompleks dan disetujui.

## Scope and Responsibilities

Mencakup:

- Token durasi/easing.
- Pola animasi komponen.
- Feedback interaksi.
- Reduced motion.
- Performa animasi.

Tidak mencakup desain statis atau copy.

## Core Principles

1. **Purposeful** — animasi menjelaskan perubahan state, bukan menghias.
2. **Fast** — sebagian besar 120–200ms; tidak ada yang menghalangi input.
3. **Subtle** — perubahan kecil pada opacity/transform; hindari gerakan besar.
4. **Consistent** — durasi/easing dari token yang sama.
5. **Interruptible** — animasi tidak mengunci UI; pengguna bisa membatalkan.
6. **Reduced motion respected** — matikan transform/loop, sisakan perubahan instan/opacity singkat.
7. **No layout shift** — reserve ruang untuk skeleton/chart/tabel.

## Technical Standards

### Token

| Token | Durasi | Easing | Penggunaan |
|---|---|---|---|
| `motion-instant` | 0ms | — | Perubahan state kritis/fokus |
| `motion-micro` | 120ms | `cubic-bezier(0.2, 0, 0, 1)` | Hover, tombol, dropdown, tooltip |
| `motion-standard` | 180ms | `cubic-bezier(0.2, 0, 0, 1)` | Dialog, toast, badge, tab |
| `motion-emphasized` | 240ms | `cubic-bezier(0.2, 0, 0, 1)` | Drawer, sidebar, collapsible |
| `motion-page` | 150ms | `cubic-bezier(0.2, 0, 0, 1)` | Fade konten halaman |
| `motion-exit` | 120–180ms | `cubic-bezier(0.4, 0, 1, 1)` | Keluar dialog/dropdown/drawer |
| `motion-chart` | 300ms | `cubic-bezier(0.2, 0, 0, 1)` | Reveal chart sekali |
| `motion-skeleton` | 1400ms loop | `linear` | Shimmer skeleton |

- Easing standar: `cubic-bezier(0.2, 0, 0, 1)`. Hindari spring/bounce untuk aplikasi bisnis.
- Durasi maksimum 300ms untuk transisi UI; skeleton loop boleh lebih lama.
- Gunakan properti `transform` dan `opacity`; hindari animasi `width`, `height`, `top`, `left` kecuali sidebar collapse yang terkontrol.

### Pola Komponen

- **Page transition**: fade konten 150ms; jangan slide seluruh halaman.
- **Sidebar**: collapse/expand 200–240ms; label fade 120ms; jangan menggeser konten dengan spring.
- **Dialog**: overlay fade 150ms; panel fade + scale `0.98 -> 1` 180ms; exit 120ms.
- **Drawer/Sheet**: slide dari sisi 240ms; overlay fade; exit 180ms.
- **Dropdown/Popover/Tooltip**: fade + translateY 4px, 120ms; tooltip delay 300ms.
- **Button**: hover background 120ms; active `scale(0.98)` 80–120ms; loading spinner menggantikan ikon, label tetap atau "Menyimpan…".
- **Hover**: hanya untuk perangkat dengan hover (`@media (hover: hover)`); jangan mengandalkan hover untuk fungsi.
- **Loading**: spinner untuk aksi singkat; skeleton untuk konten yang layout-nya diketahui; progress untuk upload/export.
- **Toast**: enter fade + translateY 8px 180ms; auto-dismiss 4–6 detik; pause on hover/focus; error penting tidak hilang otomatis.
- **Tab**: indikator underline/background 180ms; konten fade 120ms.
- **Table**: hover row 120ms; sorting indicator instan; jangan animasi tinggi baris saat filter.
- **Chart**: reveal 300ms sekali saat mount; jangan animasi ulang setiap re-render/filter cepat; hormati reduced motion.
- **Status transition**: badge crossfade/warna 180ms; tidak bounce.
- **Form validation**: error muncul inline 120ms fade; fokus ke field pertama; jangan shake.
- **Empty state**: statis atau fade-in 180ms; tanpa loop.
- **Skeleton**: shimmer halus; hormati reduced motion (gunakan static block).

## Implementation Guidelines

- Definisikan CSS variables `--duration-*`, `--ease-*`; gunakan Tailwind `transition-*`/`duration-*` atau utility.
- Untuk shadcn/ui, gunakan animasi bawaan Radix/shadcn dan sesuaikan durasi via token; jangan menambah library animasi global.
- Motion hanya jika membutuhkan orchestration kompleks (mis. drag/gesture); impor dinamis, hanya di Client Component, dan sediakan fallback reduced motion.
- Jangan animasi data angka (count-up) untuk nominal uang/statistik karena dapat menyesatkan; tampilkan langsung.
- Gunakan `will-change` hanya sementara dan terbatas.
- Pastikan animasi tidak memblokir pointer events; elemen exit tidak menangkap klik.
- Sediakan `@media (prefers-reduced-motion: reduce)` global: durasi 0.01ms untuk transform/loop, atau opacity maks 150ms; nonaktifkan shimmer/slide/scale.

## Business Rules

- Animasi tidak boleh menunda tampilnya status kritis, error, atau total pembayaran.
- Aksi destruktif tidak boleh menggunakan animasi yang menyenangkan/confetti.
- Loading pembayaran harus jelas dan mencegah double submit.
- Perubahan status workflow ditampilkan segera setelah server sukses; optimistic hanya untuk UI non-finansial.

## Security Considerations

Tidak ada risiko langsung. Jangan menampilkan data sensitif dalam animasi transisi yang tertinggal di DOM/screenshot; pastikan konten dialog ditutup/unmount.

## Performance Considerations

- Animasi hanya `transform`/`opacity`; hindari `box-shadow`, `filter: blur`, dan layout thrashing.
- Gunakan CSS transition daripada JavaScript per frame.
- Jangan animasi banyak elemen tabel sekaligus; batasi stagger.
- Skeleton harus meniru ukuran konten untuk mencegah CLS.
- Chart reveal sekali; matikan saat reduced motion.

## Accessibility Considerations

- `prefers-reduced-motion: reduce` wajib didukung.
- Fokus keyboard tidak boleh bergantung pada animasi; focus ring langsung terlihat.
- Toast penting memakai `aria-live`; error form tidak hilang otomatis.
- Animasi loop (shimmer/spinner) tidak boleh memicu masalah vestibular; sediakan versi statis.
- Jangan gunakan animasi untuk menyembunyikan konten dari screen reader.

## Anti-Patterns

- Parallax, confetti, bounce, elastic, animasi 3D.
- Page transition > 300ms atau menutup konten.
- Count-up angka uang.
- Animasi tinggi baris tabel saat filter/sort.
- Animasi berulang tanpa henti pada empty state.
- `transition-all` pada semua elemen.
- Mengabaikan reduced motion.
- Animasi dekoratif yang menambah JS berat.

## Required Workflow

1. Tentukan tujuan animasi (feedback/konteks).
2. Pilih token durasi/easing.
3. Implementasi dengan CSS/Tailwind; pastikan interruptible.
4. Uji reduced motion, keyboard, mobile.
5. Ukur performa (jank/CLS).
6. Update `docs/ANIMATION_GUIDELINES.md` bila token berubah.

## Testing Requirements

- Visual/interaction check dialog, drawer, dropdown, toast, sidebar di desktop/mobile.
- Test `prefers-reduced-motion`.
- Pastikan tidak ada layout shift pada skeleton/chart.
- Keyboard test: fokus tetap terlihat dan kembali setelah dialog tutup.
- Performance trace untuk halaman dashboard/orders.
- Pastikan double-click submit tidak membuat aksi ganda.

## Acceptance Criteria

- Durasi/easing sesuai token.
- Tidak ada animasi yang menghalangi input atau menunda data kritis.
- Reduced motion berfungsi.
- Tidak ada jank/CLS berlebihan.
- Review `design-system-lead` disetujui.

## Deliverables

- Token motion, utility/konfigurasi, implementasi komponen.
- Dokumentasi animasi.
- Bukti uji reduced motion/performa.

## Definition of Done

- Semua komponen mengikuti token.
- Reduced motion dan aksesibilitas lulus.
- Tidak ada animasi dekoratif berlebihan.
- `docs/ANIMATION_GUIDELINES.md` sinkron.

## Related Skills

`laundryos-design-system`, `laundryos-accessibility`, `laundryos-performance`, `laundryos-frontend-architecture`, `laundryos-ux-writing`.
