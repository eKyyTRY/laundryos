# Tipografi LaundryOS

**Status:** Approved  
**Authority:** `design-system-lead`  
**Sumber terkait:** `docs/DESIGN_SYSTEM.md`, `docs/WRITING_STYLE_GUIDE.md`

## 1. Font

| Peran | Font | Weight | Alasan |
|---|---|---|---|
| UI & Heading | **Plus Jakarta Sans** | 400, 500, 600, 700 | Dirancang untuk konteks Indonesia, modern, netral, mudah dibaca, variable, open-source (OFL) |
| Numeric & Code | **IBM Plex Mono** | 400, 500 | Monospace jelas, angka mudah dibedakan, tidak dekoratif, open-source (OFL) |

Fallback:

```css
--font-sans: var(--font-plus-jakarta), ui-sans-serif, system-ui, -apple-system,
  "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
--font-mono: var(--font-ibm-plex-mono), ui-monospace, SFMono-Regular, Menlo,
  Consolas, monospace;
```

Implementasi `next/font/google`:

```ts
const sans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-plus-jakarta',
  preload: true,
});

const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-ibm-plex-mono',
  preload: false,
});
```

- Hanya dua family; tidak ada CDN runtime; tidak ada font ikon (gunakan Lucide).
- Jangan memuat weight yang tidak dipakai.

## 2. Skala

| Token | Size / Line-height | Weight | Penggunaan |
|---|---|---|---|
| `text-2xs` | 11/14 | 500 | Meta kecil (bukan body) |
| `text-xs` | 12/16 | 400–500 | Caption, helper, badge |
| `text-sm` | 13/18 | 400–500 | Tabel padat, label form |
| `text-base` | 14/20 | 400 | Body default |
| `text-md` | 16/24 | 400–500 | Body nyaman, input mobile |
| `text-lg` | 18/28 | 600 | Subheading |
| `text-xl` | 20/28 | 600 | Judul card/section |
| `text-2xl` | 24/32 | 700 | Judul halaman |
| `text-3xl` | 30/36 | 700 | Judul halaman utama |
| `text-4xl` | 36/44 | 700 | Angka KPI besar |
| `text-5xl` | 48/56 | 700 | Angka KPI utama (jarang) |

Aturan:

- Body default aplikasi 14px/20px.
- Input di mobile minimal 16px untuk mencegah zoom iOS.
- Heading >= 24px memakai tracking -0.01em s/d -0.02em.
- Label form 13px/18px weight 500.
- Helper/caption 12px/16px `--muted-foreground`.
- Informasi penting tidak boleh < 12px.
- Paragraf panjang 70–80 karakter per baris.

## 3. Hierarki

- Satu `h1` per halaman (24–30px).
- Section `h2` 18–20px; sub-section `h3` 16px/600.
- Page description 14px muted.
- Card title 16px/600; stat label 12–13px/500 muted; stat value 24–36px/700.
- Jangan melompati level heading.

## 4. Numeric & Monospace

- Gunakan `font-variant-numeric: tabular-nums` pada nominal, berat, quantity, persentase, tanggal di tabel/KPI.
- Rata kanan untuk kolom angka di tabel.
- Format:
  - Uang: `Rp75.000` (tanpa spasi, tanpa desimal).
  - Berat: `5 kg`; desimal `5,25 kg`.
  - Tanggal: `23 Des 2026`; dengan waktu `23 Des 2026, 14.30`.
  - Nomor pesanan/pembayaran: `LDR-20261223-0001`, `PAY-20261223-0001` (mono/tabular, tidak terpotong).
- IBM Plex Mono untuk nomor pesanan, kode pembayaran, SKU, dan angka yang butuh alignment; bukan untuk body.

## 5. Contoh Penggunaan

| Elemen | Kelas/token | Contoh |
|---|---|---|
| Judul halaman | `text-2xl font-bold tracking-tight` | "Pesanan" |
| Deskripsi halaman | `text-sm text-muted-foreground` | "Kelola pesanan yang masuk dan pantau status pengerjaannya." |
| Judul section | `text-lg font-semibold` | "Ringkasan hari ini" |
| Label form | `text-sm font-medium` | "Berat aktual (kg)" |
| Helper | `text-xs text-muted-foreground` | "Masukkan berat hasil timbangan." |
| Body | `text-sm` / `text-base` | Isi tabel/deskripsi |
| KPI | `text-3xl font-bold tabular-nums` | "Rp1.250.000" |
| Badge | `text-xs font-medium` | "Siap Diambil" |
| Nomor pesanan | `font-mono text-sm tabular-nums` | "LDR-20261223-0001" |

## 6. Responsif

- Mobile: judul halaman 24px, body 14px, input 16px.
- Desktop: judul halaman 30px, body 14–16px.
- Tabel mobile tidak mengecilkan font < 12px; gunakan kartu/scroll.
- Nomor pesanan panjang boleh memakai `text-xs` mono di mobile, tetapi tidak terpotong.

## 7. Aksesibilitas

- Kontras teks memenuhi WCAG AA.
- Jangan memakai weight tipis di atas background sibuk.
- Jangan mengandalkan uppercase/italic/warna saja untuk status.
- Gunakan unit `rem` agar zoom 200% tetap proporsional.
- `font-display: swap` dan fallback metrik mirip mengurangi CLS.

## 8. Performa

- `next/font` self-host; subset Latin.
- Preload hanya sans; mono `preload: false`.
- Batasi file font; hindari 6+ weight.
- Ukur CLS dan font loading di Lighthouse.
- PDF nota meng-embed font agar tampilan konsisten.

## 9. Anti-Patterns

- Font display dekoratif untuk UI.
- Tiga family atau lebih.
- Body 12px di desktop.
- Angka tidak tabular di tabel/KPI.
- Font dari CDN runtime.
- Uppercase untuk kalimat panjang.
- Menulis `Rp 75.000,00` di UI tanpa kebutuhan sen.
- Monospace untuk seluruh halaman.

## 10. Referensi

- `.agents/skills/laundryos-typography/SKILL.md`
- `.agents/skills/laundryos-accessibility/SKILL.md`
- `.agents/skills/laundryos-performance/SKILL.md`
