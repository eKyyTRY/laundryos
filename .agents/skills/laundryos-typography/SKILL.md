---
name: laundryos-typography
description: Sistem tipografi LaundryOS dengan Plus Jakarta Sans dan IBM Plex Mono, skala heading/body/label/numeric, serta aturan loading dan keterbacaan Bahasa Indonesia.
---

# LaundryOS Typography

## Skill Name

`laundryos-typography`

## Description

Skill ini menetapkan font, skala, weight, line-height, letter-spacing, gaya heading/body/caption/label, tipografi angka, dan monospace untuk LaundryOS.

## Purpose

Menjamin keterbacaan, konsistensi hierarki, dan performa loading font pada antarmuka operasional berbahasa Indonesia.

## Project Context

UI utama Bahasa Indonesia (karakter Latin). Pengguna membaca angka, nominal rupiah, berat, tanggal, nomor pesanan, dan status dalam jumlah besar. Font harus modern, profesional, tidak melelahkan untuk penggunaan lama, dan tersedia secara open-source.

## Scope and Responsibilities

Mencakup:

- Pemilihan font dan rasionalnya.
- Skala tipografi dan token.
- Penggunaan weight/line-height/tracking.
- Numeric dan monospace.
- Loading font dan fallback.
- Aturan responsif.

Tidak mencakup warna/layout (`laundryos-design-system`) atau copy (`laundryos-ux-writing`).

## Core Principles

1. **Readable first** — ukuran dan kontras mengalahkan estetika.
2. **Two families only** — satu sans untuk UI, satu mono untuk angka/kode yang butuh alignment.
3. **Consistent hierarchy** — heading, body, label, caption, numeric punya token tetap.
4. **Numbers align** — nominal, berat, dan tabel memakai `tabular-nums`.
5. **Performance-aware** — self-host via `next/font`, subset Latin, weight terbatas.
6. **No trendy decoration** — tidak memakai font display dekoratif untuk UI.
7. **Indonesian-friendly** — mendukung karakter Latin, tanda baca, dan format Rupiah.

## Technical Standards

### Font Families

| Peran | Font | Alasan | Weight |
|---|---|---|---|
| UI/Heading | **Plus Jakarta Sans** | Dirancang untuk konteks Indonesia, modern, netral, x-height baik, variable font, open-source (OFL) | 400, 500, 600, 700 |
| Numeric/Code | **IBM Plex Mono** | Angka monospace jelas, karakter mudah dibedakan, open-source (OFL), tidak dekoratif | 400, 500 |

- Fallback: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`; mono: `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`.
- Implementasi via `next/font/google` dengan `variable: '--font-sans'` dan `variable: '--font-mono'`, `display: 'swap'`, `subsets: ['latin']`, `preload: true` untuk sans, `preload: false` untuk mono (dimuat saat dipakai).
- Jangan memuat font dari CDN eksternal pada runtime.
- Jangan memakai lebih dari 2 family.

### Type Scale

| Token | Size / Line-height | Weight | Penggunaan |
|---|---|---|---|
| `text-2xs` | 11/14 | 500 | Label kecil, meta (hindari untuk body) |
| `text-xs` | 12/16 | 400–500 | Caption, helper, badge |
| `text-sm` | 13/18 | 400–500 | Tabel padat, label form |
| `text-base` | 14/20 | 400 | Body default aplikasi |
| `text-md` | 16/24 | 400–500 | Body nyaman, input mobile |
| `text-lg` | 18/28 | 600 | Subheading |
| `text-xl` | 20/28 | 600 | Judul card/section |
| `text-2xl` | 24/32 | 700 | Judul halaman |
| `text-3xl` | 30/36 | 700 | Judul halaman utama/hero |
| `text-4xl` | 36/44 | 700 | Angka KPI besar |
| `text-5xl` | 48/56 | 700 | Angka KPI utama (jarang) |

- Body default aplikasi: 14px/20px; form input minimal 16px di mobile untuk mencegah zoom iOS.
- Heading: `tracking-tight` (-0.01em s/d -0.02em) untuk 24px ke atas; body tracking normal.
- Label form: 13px/18px, weight 500, warna `--foreground`; helper 12px/16px `--muted-foreground`.
- Caption/meta: 12px/16px; jangan gunakan di bawah 12px untuk informasi penting.
- Letter spacing: uppercase label maksimal 0.04em; hindari uppercase untuk kalimat panjang.
- Paragraf panjang maksimal 70–80 karakter per baris.

### Numeric Typography

- Nominal rupiah, berat, quantity, persentase, tanggal di tabel/KPI: `font-variant-numeric: tabular-nums;` dan rata kanan di tabel.
- Format Rupiah: `Rp75.000` (tanpa spasi, tanpa desimal) untuk UI; `Intl.NumberFormat('id-ID')`.
- Berat: `5 kg` (spasi sebelum satuan); desimal `5,25 kg` sesuai locale Indonesia.
- Tanggal: `23 Des 2026`, `23 Des 2026, 14.30` (locale id-ID, timezone Asia/Jakarta).
- Nomor pesanan/pembayaran: mono atau tabular, jangan dipecah ke baris berbeda; `LDR-20261223-0001`.
- Gunakan IBM Plex Mono untuk nomor pesanan, kode pembayaran, SKU, token pendek, dan angka yang butuh alignment kolom; jangan untuk seluruh body.
- Di dark mode, jangan menurunkan opacity angka di bawah batas kontras.

### Hierarchy

- Satu `h1` per halaman (judul halaman); section `h2`; sub-section `h3`.
- Page title 24–30px; page description 14px muted; section title 18–20px.
- Card title 16px/600; stat label 12–13px/500 muted; stat value 24–36px/700 tabular.
- Jangan melompati level heading.

## Implementation Guidelines

- Definisikan token di `globals.css`/Tailwind theme: `fontFamily.sans`, `fontFamily.mono`, `fontSize` dengan line-height.
- Gunakan kelas semantik komponen (`text-page-title`, `text-section-title`, `text-body`, `text-label`, `text-caption`, `text-numeric`) agar konsisten.
- `next/font` diletakkan di root layout dan variabel diteruskan ke `<html>`/`<body>`.
- Jangan memuat weight yang tidak dipakai; jika variable font tersedia, manfaatkan.
- `font-feature-settings: "tnum" 1` hanya pada elemen angka; jangan global jika mengganggu teks.
- Untuk cetak nota, gunakan font yang sama atau fallback sistem yang aman; pastikan PDF meng-embed font.

## Business Rules

- Nominal rupiah selalu format Indonesia dan tidak terpotong.
- Nomor pesanan tidak boleh terpotong di mobile; gunakan wrap aman atau ukuran mono lebih kecil.
- Status dan label mengikuti glossary, bukan singkatan internal seperti `READY_FOR_PICKUP` di UI (gunakan "Siap Diambil").
- Istilah teknis seperti "Quality Control" boleh tampil sebagai "Quality Control" sesuai glossary.

## Security Considerations

Tidak ada risiko keamanan langsung. Pastikan font dimuat dari sumber yang dikontrol/self-host dan tidak mengeksekusi konten eksternal.

## Performance Considerations

- `next/font` meng-self-host font dan menghilangkan request ke Google saat runtime.
- Subset Latin saja; preload hanya sans; mono `preload: false`.
- Batasi weight; hindari 6+ file font.
- Gunakan `font-display: swap` dan ukuran fallback yang mirip untuk mengurangi CLS.
- Jangan memuat font ikon; gunakan Lucide.

## Accessibility Considerations

- Body minimal 14px; jangan memakai teks < 12px untuk informasi penting.
- Kontras teks memenuhi WCAG AA; jangan memakai weight tipis di atas background sibuk.
- Jangan mengandalkan huruf besar/italic saja untuk menandai status.
- Pengguna dapat zoom hingga 200% tanpa kehilangan konten; gunakan unit rem untuk tipografi.
- Dukung `prefers-reduced-motion` tidak relevan di sini.

## Anti-Patterns

- Memakai font display dekoratif untuk UI.
- Tiga family font atau lebih.
- Body 12px di desktop.
- Angka tidak tabular di tabel/KPI.
- Memuat font dari CDN runtime.
- Uppercase untuk kalimat panjang.
- Menulis nominal sebagai `Rp 75.000,00` di UI yang tidak butuh sen.
- Memakai monospace untuk seluruh halaman.

## Required Workflow

1. Cek token tipografi yang ada.
2. Pilih peran: heading, body, label, caption, numeric.
3. Terapkan token dan format locale.
4. Cek mobile/desktop, light/dark, zoom 200%.
5. Ukur loading font/CLS.
6. Update `docs/TYPOGRAPHY.md` bila token berubah.

## Testing Requirements

- Visual check skala di 360/768/1280px.
- Cek angka tabular di tabel/KPI (lebar kolom stabil).
- Cek format Rupiah/tanggal/berat.
- Cek font loading tidak menyebabkan FOIT/CLS berlebihan.
- axe check kontras teks.
- PDF receipt memakai font ter-embed.

## Acceptance Criteria

- Hanya dua family font yang dipakai.
- Hierarki heading/body/label konsisten.
- Angka tabular dan format Indonesia benar.
- Tidak ada teks penting < 12px.
- Font self-hosted dan tidak memblokir render.
- Review `design-system-lead` disetujui.

## Deliverables

- Konfigurasi `next/font`, token tipografi, kelas utilitas.
- Dokumentasi tipografi.
- Bukti visual/aksesibilitas.

## Definition of Done

- Token tipografi dipakai seluruh halaman.
- Loading font dan CLS terukur.
- Kontras/zoom lulus.
- `docs/TYPOGRAPHY.md` sinkron.

## Related Skills

`laundryos-design-system`, `laundryos-accessibility`, `laundryos-responsive-layout`, `laundryos-performance`, `laundryos-frontend-architecture`.
