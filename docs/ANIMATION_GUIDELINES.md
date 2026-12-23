# Animation & Interaction Guidelines

**Status:** Approved  
**Authority:** `design-system-lead`  
**Sumber terkait:** `docs/DESIGN_SYSTEM.md`, `docs/TYPOGRAPHY.md`

## 1. Prinsip

- Animasi harus **purposeful**: menjelaskan perubahan state, memberi feedback, atau menjaga konteks.
- **Subtle & fast**: sebagian besar 120–200ms; tidak menghalangi input.
- **Consistent**: durasi/easing dari token yang sama.
- **Interruptible**: pengguna dapat membatalkan/mengabaikan animasi.
- **Reduced motion respected**.
- **No decoration**: tidak ada parallax, confetti, bounce, atau loop yang mengganggu.

## 2. Token Motion

| Token | Durasi | Easing | Penggunaan |
|---|---|---|---|
| `motion-instant` | 0ms | — | Fokus/state kritis |
| `motion-micro` | 120ms | `cubic-bezier(0.2, 0, 0, 1)` | Hover, tombol, dropdown, tooltip |
| `motion-standard` | 180ms | `cubic-bezier(0.2, 0, 0, 1)` | Dialog, toast, badge, tab |
| `motion-emphasized` | 240ms | `cubic-bezier(0.2, 0, 0, 1)` | Drawer, sidebar, collapsible |
| `motion-page` | 150ms | `cubic-bezier(0.2, 0, 0, 1)` | Fade konten halaman |
| `motion-exit` | 120–180ms | `cubic-bezier(0.4, 0, 1, 1)` | Keluar dialog/dropdown/drawer |
| `motion-chart` | 300ms | `cubic-bezier(0.2, 0, 0, 1)` | Reveal chart sekali |
| `motion-skeleton` | 1400ms loop | `linear` | Shimmer skeleton |

- Easing standar: `cubic-bezier(0.2, 0, 0, 1)`.
- Hindari spring/bounce/elastic untuk aplikasi bisnis.
- Animasikan `transform` dan `opacity`; hindari `width`, `height`, `top`, `left` kecuali sidebar collapse terkontrol.

## 3. Pola per Komponen

| Komponen | Pola |
|---|---|
| Page transition | Fade konten 150ms; tanpa slide seluruh halaman |
| Sidebar | Collapse/expand 200–240ms; label fade 120ms |
| Dialog | Overlay fade 150ms; panel fade + scale 0.98→1 180ms; exit 120ms |
| Drawer/Sheet | Slide 240ms; overlay fade; exit 180ms |
| Dropdown/Popover | Fade + translateY 4px, 120ms |
| Tooltip | Delay 300ms, fade 120ms |
| Button | Hover 120ms; active scale 0.98; loading spinner |
| Hover | Hanya `@media (hover: hover)`; bukan fungsi utama |
| Loading | Spinner untuk aksi singkat; skeleton untuk layout diketahui |
| Toast | Fade + translateY 8px 180ms; auto-dismiss 4–6s; error penting tidak auto-dismiss |
| Tab | Indikator 180ms; konten fade 120ms |
| Tabel | Hover row 120ms; sort indicator instan; tanpa animasi tinggi baris |
| Chart | Reveal 300ms sekali; tidak ulang setiap re-render |
| Status badge | Crossfade/warna 180ms; tanpa bounce |
| Form validation | Error inline fade 120ms; fokus ke field pertama; tanpa shake |
| Empty state | Statis/fade 180ms; tanpa loop |

## 4. Loading & Feedback

- Tombol submit menampilkan spinner dan mencegah double submit; teks "Menyimpan…" atau tetap.
- Pembayaran/verifikasi: tampilkan status proses yang jelas; jangan optimistic untuk status pembayaran.
- Skeleton harus meniru ukuran konten untuk mencegah CLS.
- Progress bar untuk upload/export.
- Error kritis tampil inline dan toast; tidak hilang otomatis.
- Jangan animasi count-up untuk nominal uang atau KPI karena dapat menyesatkan.

## 5. Reduced Motion

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

- Nonaktifkan transform/slide/scale/shimmer; perubahan state tetap jelas.
- Chart langsung tampil tanpa animasi.
- Skeleton menjadi blok statis.
- Toast/dialog tetap muncul/hilang tanpa slide.

## 6. Implementasi

- Definisikan token `--duration-*`, `--ease-*` di `globals.css`; gunakan utility Tailwind/shadcn.
- Gunakan animasi bawaan Radix/shadcn untuk dialog/dropdown, disesuaikan dengan token.
- Motion (library) hanya untuk orchestration kompleks; impor dinamis di Client Component, sediakan fallback reduced motion.
- Jangan `transition-all`; pilih properti spesifik.
- `will-change` hanya sementara.
- Elemen exit tidak boleh menangkap pointer events.

## 7. Performa

- Hanya `transform`/`opacity`; hindari `box-shadow`, `filter: blur`, dan layout thrashing.
- CSS transition lebih diutamakan daripada animasi JS per frame.
- Batasi stagger; jangan animasi seluruh baris tabel.
- Ukur jank/CLS di halaman dashboard/orders.

## 8. Aksesibilitas

- Fokus keyboard tidak bergantung pada animasi; focus ring langsung terlihat.
- Toast penting memakai `aria-live`.
- Loop (shimmer/spinner) tidak memicu masalah vestibular; sediakan versi statis.
- Animasi tidak menyembunyikan konten dari screen reader.
- `prefers-reduced-motion` wajib diuji.

## 9. Do & Don't

**Do**
- Gunakan token durasi/easing.
- Feedback jelas untuk simpan/verifikasi/cancel.
- Uji reduced motion dan mobile.
- Jaga animasi di bawah 300ms.

**Don't**
- Parallax, confetti, bounce, elastic, 3D.
- Page transition yang menutup konten.
- Count-up angka uang.
- Animasi tinggi baris tabel saat filter/sort.
- Loop tanpa henti pada empty state.
- Animasi dekoratif yang menambah JS berat.

## 10. Referensi

- `.agents/skills/laundryos-animation-interaction/SKILL.md`
- `.agents/skills/laundryos-accessibility/SKILL.md`
- `.agents/skills/laundryos-performance/SKILL.md`
