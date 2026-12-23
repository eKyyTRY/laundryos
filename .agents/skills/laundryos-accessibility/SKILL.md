---
name: laundryos-accessibility
description: Standar aksesibilitas LaundryOS mengacu WCAG 2.2 AA untuk keyboard, fokus, kontras, semantik, form, tabel, dialog, chart, QR scanner, dan pengumuman status.
---

# LaundryOS Accessibility

## Skill Name

`laundryos-accessibility`

## Description

Skill ini menetapkan standar aksesibilitas UI LaundryOS agar dapat digunakan dengan keyboard, screen reader, zoom, dan berbagai kemampuan pengguna, tanpa mengorbankan efisiensi operasional.

## Purpose

Memastikan semua pengguna, termasuk yang menggunakan keyboard atau pembaca layar, dapat menyelesaikan alur inti: membuat pesanan, memindai QR, memperbarui tahapan, mengisi QC, mencatat pembayaran, dan membaca laporan.

## Project Context

Aplikasi web responsif, banyak tabel/form, warna status, chart, QR scanner kamera, dan nota cetak. Target: WCAG 2.2 Level AA untuk halaman dan alur inti.

## Scope and Responsibilities

Mencakup:

- Semantik, heading, landmark, skip link.
- Keyboard dan fokus.
- Kontras dan penggunaan warna.
- Form, error, dan validasi.
- Tabel, pagination, dialog, toast, tabs.
- Chart dan QR scanner.
- Zoom, reflow, target sentuh, motion.

Tidak mencakup performa atau SEO.

## Core Principles

1. **Keyboard operable** — semua fungsi dapat dijalankan tanpa mouse.
2. **Visible focus** — fokus selalu terlihat dan logis.
3. **Semantic HTML first** — gunakan elemen native sebelum ARIA.
4. **Don't rely on color** — status/error selalu punya teks/ikon.
5. **Predictable** — urutan fokus dan perilaku konsisten.
6. **Error is actionable** — terkait field, terbaca screen reader.
7. **Robust** — bekerja dengan zoom 200%, reflow 320px, dan screen reader umum.

## Technical Standards

- Target WCAG 2.2 AA.
- Kontras teks normal >= 4.5:1; teks besar >= 3:1; komponen UI/fokus >= 3:1.
- Skip link "Lewati ke konten utama" ke `#main-content`.
- Landmark: `header`, `nav`, `main`, `aside`; satu `h1` per halaman; heading tidak melompat.
- Semua tombol/link memiliki nama aksesibel; tombol ikon memakai `aria-label` + tooltip.
- Fokus terlihat: outline/ring 2px dengan offset; jangan `outline: none` tanpa pengganti.
- Urutan fokus mengikuti visual; jangan positive `tabIndex`.
- Form: label eksplisit, `htmlFor`/`id`, `aria-describedby` untuk helper/error, `aria-invalid`, `autocomplete`, `inputmode`; error summary di atas form untuk form panjang.
- Error disampaikan sebagai teks; fokus ke field error pertama setelah submit.
- Dialog: `role="dialog"`, `aria-modal`, judul terhubung `aria-labelledby`, focus trap, Esc menutup, fokus kembali ke trigger.
- Toast: `aria-live="polite"` untuk info, `assertive` untuk error kritis; tidak hilang otomatis untuk error.
- Tabel: `<caption>`/heading, `scope="col"`, header tetap; tombol sort mengumumkan state (`aria-sort`).
- Pagination: tombol dengan label jelas, `aria-current="page"`.
- Tabs: role/tablist/tab/tabpanel, navigasi panah, `aria-selected`.
- Chart: sediakan ringkasan teks dan tabel data alternatif; jangan hanya canvas/SVG.
- QR scanner: sediakan input manual token/nomor pesanan dan fallback tanpa kamera; error kamera diumumkan.
- Status workflow: badge dengan teks; perubahan status diumumkan via live region.
- Target sentuh minimal 24×24 CSS px (WCAG 2.2), rekomendasi 44×44 di mobile.
- Reflow: konten dapat digunakan pada lebar 320px tanpa scroll horizontal halaman (scroll tabel dalam container boleh).
- Text spacing: tidak terpotong saat spacing pengguna diperbesar.
- `prefers-reduced-motion` didukung.
- Bahasa halaman: `lang="id"`.

## Implementation Guidelines

- Gunakan komponen shadcn/ui/Radix yang sudah accessible; jangan membuat dialog/dropdown manual dari `div`.
- `onClick` hanya pada elemen interaktif native (`button`, `a`); jangan `div onClick`.
- Untuk ikon dekoratif: `aria-hidden="true"`; untuk ikon informatif: beri nama.
- Gunakan `aria-live="polite"` untuk total/ringkasan yang berubah, bukan setiap ketikan.
- Form panjang: error summary dengan tautan ke field; fokus otomatis ke summary/first error.
- Tabel mobile: jika berubah menjadi kartu, pertahankan label kolom di setiap nilai.
- Chart Recharts: `accessibilityLayer` bila tersedia + tabel tersembunyi/accordion.
- PDF/nota: gunakan heading/struktur teks, bukan gambar; kontras cukup untuk cetak.
- Uji dengan keyboard saja, VoiceOver/NVDA, dan zoom 200%.

## Business Rules

- Alur inti tidak boleh memerlukan interaksi desktop-only.
- QR scanner harus selalu memiliki alternatif manual.
- Tombol aksi penting tidak boleh hanya ikon tanpa label.
- Status dan error harus dapat dipahami tanpa warna.
- Cetak nota harus terbaca dalam grayscale.

## Security Considerations

Tidak ada risiko langsung. Pastikan live region tidak mengumumkan data sensitif (token, nomor referensi) yang tidak perlu.

## Performance Considerations

Aksesibilitas tidak boleh menambah JS berat; gunakan komponen native/Radix. Hindari animasi yang memicu motion sickness. Pastikan focus management tidak menyebabkan re-render besar.

## Accessibility Considerations

Ini adalah inti skill; terapkan seluruh standar di atas pada setiap halaman, form, tabel, dialog, chart, dan scanner.

## Anti-Patterns

- `outline: none` tanpa focus style.
- `div` dengan `onClick` sebagai tombol.
- Placeholder sebagai satu-satunya label.
- Error hanya berwarna merah.
- Dialog tanpa focus trap/restore.
- Tabel tanpa header scope.
- Chart tanpa alternatif teks.
- Scanner kamera tanpa fallback.
- `aria-*` asal pasang tanpa memahami semantik.
- Kontras teks abu-abu muda di atas putih.
- Target sentuh < 24px.

## Required Workflow

1. Identifikasi alur dan komponen yang berubah.
2. Terapkan semantik, label, dan keyboard behavior.
3. Cek kontras, fokus, error, dan live region.
4. Uji keyboard, zoom 200%, 320px, screen reader.
5. Jalankan axe dan perbaiki temuan.
6. Catat hasil di laporan QA.

## Testing Requirements

- axe/accessibility scan halaman utama: 0 critical/serious.
- Keyboard-only: login, buat order, scan QR (dengan fallback), update status, QC, payment, report.
- Screen reader: form error, dialog, toast, status change.
- Zoom 200% dan reflow 320px.
- Kontras otomatis/manual untuk token utama dan status.
- Chart/table alternative tersedia.
- Reduced motion.

## Acceptance Criteria

- Alur inti dapat diselesaikan keyboard-only.
- Tidak ada pelanggaran kontras AA pada teks/komponen.
- Semua form memiliki label dan error yang terkait.
- Dialog/tabel/chart/scanner memenuhi standar.
- axe tidak menemukan critical/serious.
- Review `design-system-lead`/QA selesai.

## Deliverables

- Perbaikan komponen/halaman.
- Hasil axe dan catatan uji manual.
- Update `docs/DESIGN_SYSTEM.md`/`docs/TESTING.md` bila perlu.

## Definition of Done

- Test aksesibilitas lulus untuk halaman yang diubah.
- Tidak ada regresi keyboard/fokus.
- Temuan critical/serious tertutup.
- Bukti uji terdokumentasi.

## Related Skills

`laundryos-design-system`, `laundryos-typography`, `laundryos-responsive-layout`, `laundryos-frontend-architecture`, `laundryos-qr-receipt`, `laundryos-testing`.
