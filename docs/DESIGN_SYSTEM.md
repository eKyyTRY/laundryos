# Design System LaundryOS

**Status:** Approved  
**Authority:** `design-system-lead`  
**Sumber terkait:** `PRD.md` §12, `docs/TYPOGRAPHY.md`, `docs/ANIMATION_GUIDELINES.md`, `docs/WRITING_STYLE_GUIDE.md`

## 1. Brand

- **Personality:** terpercaya, rapi, efisien, bersahabat, profesional.
- **Positioning:** alat kerja operasional bisnis laundry, bukan aplikasi konsumen.
- **Prinsip visual:** jelas, tenang, minimalis, bersih, berorientasi data.
- **Arah:** Deep Emerald sebagai warna utama, latar off-white, surface putih, teks dark charcoal, border halus, shadow minimal, sudut lembut.

## 2. Warna

### 2.1 Token Light

| Token | Nilai | Penggunaan |
|---|---|---|
| `--background` | `#F6F8F6` | Latar aplikasi |
| `--foreground` | `#17211C` | Teks utama |
| `--surface` | `#FFFFFF` | Card, dialog, tabel |
| `--surface-muted` | `#EEF3F0` | Header tabel, section muted |
| `--surface-subtle` | `#F3F6F4` | Hover lembut, input disabled |
| `--border` | `#D9E2DD` | Border default |
| `--border-strong` | `#B9C8C0` | Border kuat/fokus |
| `--primary` | `#0F5C45` | Aksi utama, brand |
| `--primary-hover` | `#0B4A37` | Hover primary |
| `--primary-foreground` | `#FFFFFF` | Teks di atas primary |
| `--secondary` | `#DDF1E7` | Soft green |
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

### 2.2 Token Dark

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

- Implementasi: CSS variables + mapping Tailwind/shadcn.
- Dark mode memakai class `.dark`; default light. Toggle tema (jika ditampilkan) harus accessible.
- Kontras teks utama >= 4.5:1; teks besar >= 3:1; komponen/fokus >= 3:1.

### 2.3 Warna Status Pesanan

| Status | Light bg / text | Dark bg / text | Label UI |
|---|---|---|---|
| `RECEIVED` | `#DBEAFE` / `#1E40AF` | `#172554` / `#93C5FD` | Diterima |
| `SORTING` | `#E2E8F0` / `#334155` | `#1E293B` / `#CBD5E1` | Penyortiran |
| `WASHING` | `#CFFAFE` / `#155E75` | `#083344` / `#67E8F9` | Pencucian |
| `DRYING` | `#FFEDD5` / `#9A3412` | `#431407` / `#FDBA74` | Pengeringan |
| `IRONING` | `#F3E8FF` / `#6B21A8` | `#3B0764` / `#D8B4FE` | Penyetrikaan |
| `QUALITY_CONTROL` | `#FEF3C7` / `#92400E` | `#451A03` / `#FCD34D` | Quality Control |
| `PACKAGING` | `#CCFBF1` / `#115E59` | `#042F2E` / `#5EEAD4` | Pengemasan |
| `READY_FOR_PICKUP` | `#DCFCE7` / `#166534` | `#052E16` / `#86EFAC` | Siap Diambil |
| `COMPLETED` | `#065F46` / `#ECFDF5` | `#A7F3D0` / `#064E3B` | Selesai |
| `CANCELLED` | `#FEE2E2` / `#991B1B` | `#450A0A` / `#FCA5A5` | Dibatalkan |

- Badge selalu memakai teks; warna bukan satu-satunya pembeda.
- Jangan memakai warna status untuk elemen non-status.

## 3. Tipografi

Ringkasan (detail di `docs/TYPOGRAPHY.md`):

- UI/Heading: **Plus Jakarta Sans** (400/500/600/700).
- Numeric/Code: **IBM Plex Mono** (400/500).
- Body default 14px/20px; input mobile 16px; heading halaman 24–30px; KPI 24–36px.
- Angka memakai `tabular-nums`, rata kanan di tabel.
- Format: `Rp75.000`, `5 kg`, `23 Des 2026`, `14.30 WIB`.

## 4. Spacing, Radius, Shadow

- Spacing 4px scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- Radius: `sm=6`, `md=8`, `lg=10`, `xl=14`, `2xl=18`, `full=9999`.
- Shadow: `xs=0 1px 2px rgb(16 32 24 / .05)`, `sm=0 1px 3px rgb(16 32 24 / .08)`, `md=0 8px 24px rgb(16 32 24 / .08)`.
- Tabel memakai border, bukan shadow besar.

## 5. Layout

- Container maksimum 1440px; padding konten 24px desktop, 16px mobile.
- Sidebar desktop 256px (collapsed 72px); topbar 64px; breadcrumb.
- Breakpoint: `sm=640`, `md=768`, `lg=1024`, `xl=1280`, `2xl=1536`.
- KPI grid: 1 kolom mobile, 2 tablet, 4 desktop.
- Form: 1 kolom mobile; 2 kolom desktop untuk field pendek; action bar sticky mobile.
- Tabel: baris 44px desktop, 48px mobile; header 40px.

## 6. Komponen Wajib

Button, Input, Select, Textarea, Checkbox, Radio, Switch, Dialog, Drawer/Sheet, Dropdown, Tooltip, Popover, Tabs, Badge, Alert, Toast, Skeleton, EmptyState, ErrorState, DataTable, Pagination, DatePicker, SearchInput, StatCard, PageHeader, Breadcrumb, ConfirmDialog, StatusBadge, QRScanner, Receipt.

### Varian & Ukuran

- Button: `primary`, `secondary`, `outline`, `ghost`, `danger`, `link`; ukuran `sm` 32–36px, `md` 40px, `lg` 44px.
- Input state: default, hover, focus-visible (ring 2px + offset), invalid, disabled, read-only.
- Dialog untuk konfirmasi/aksi singkat; Sheet/Drawer untuk detail/form panjang di mobile.
- Toast untuk feedback singkat; error kritis juga inline dan tidak hilang otomatis.
- EmptyState: ikon sederhana, judul, penjelasan, CTA.
- StatusBadge memetakan status ke token + label Indonesia.

## 7. State & Feedback

Setiap halaman/komponen wajib mendesain:

- Loading (skeleton untuk layout diketahui, spinner untuk aksi singkat).
- Empty (fakta + langkah berikutnya).
- Error (apa yang gagal + tindakan).
- Success (pesan singkat + refresh data).
- Disabled/unauthorized (alasan jelas, tanpa membocorkan data).

## 8. Do & Don't

**Do**
- Gunakan token dan komponen yang ada.
- Satu aksi utama per layar.
- Tampilkan angka penting dengan jelas dan satuan.
- Uji light/dark, mobile/desktop, keyboard.

**Don't**
- Hex/px acak di komponen.
- Lebih dari satu tombol primary dominan.
- Tabel font < 12px atau tombol ikon tanpa label.
- Card di dalam card berlapis.
- Warna status untuk dekorasi.
- Komponen duplikat.

## 9. Governance

- Perubahan token/komponen wajib review `design-system-lead` dan update dokumen.
- Komponen baru hanya jika varian yang ada tidak cukup.
- Review UI wajib mengecek kontras, fokus, responsif, copy, dan status.

## 10. Referensi

- `.agents/skills/laundryos-design-system/SKILL.md`
- `.agents/skills/laundryos-typography/SKILL.md`
- `.agents/skills/laundryos-animation-interaction/SKILL.md`
- `.agents/skills/laundryos-ux-writing/SKILL.md`
- `.agents/skills/laundryos-accessibility/SKILL.md`
