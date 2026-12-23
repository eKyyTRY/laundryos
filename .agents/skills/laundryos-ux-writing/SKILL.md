---
name: laundryos-ux-writing
description: Panduan penulisan UI Bahasa Indonesia LaundryOS untuk nada, label, tombol, validasi, error, konfirmasi, empty state, notifikasi, insight, dan glossary istilah.
---

# LaundryOS UX Writing

## Skill Name

`laundryos-ux-writing`

## Description

Skill ini menetapkan standar penulisan seluruh teks antarmuka LaundryOS: nada bicara, struktur kalimat, label, pesan, dan glossary istilah agar konsisten, jelas, dan mudah dipahami pengguna laundry.

## Purpose

Membuat pengguna cepat memahami apa yang terjadi dan apa yang harus dilakukan, tanpa jargon teknis atau bahasa robotik.

## Project Context

Pengguna: OWNER (pemilik), ADMIN/kasir, OPERATOR. Bahasa utama Indonesia. Mereka bekerja cepat, kadang di ponsel. Teks harus singkat, sopan, langsung, dan konsisten. Hindari istilah teknis internal seperti `entity`, `payload`, `record`, `fetch`, atau nama status enum.

## Scope and Responsibilities

Mencakup:

- Voice & tone.
- Standar page title, description, heading, button, label, placeholder, helper, validation, error, success, confirmation, empty state, tooltip, notification, dashboard insight, AI response.
- Format angka, uang, tanggal, satuan.
- Glossary istilah LaundryOS.
- Kapitalisasi dan tanda baca.

Tidak mencakup dokumentasi teknis developer (lihat `laundryos-documentation`).

## Core Principles

1. **Jelas** — satu kalimat, satu maksud.
2. **Singkat** — buang kata yang tidak menambah makna.
3. **Manusiawi** — seperti rekan kerja yang membantu, bukan mesin.
4. **Konsisten** — satu istilah untuk satu konsep.
5. **Dapat ditindaklanjuti** — error/empty selalu memberi langkah berikutnya.
6. **Tidak menghakimi** — jangan menyalahkan pengguna.
7. **Jujur** — bedakan fakta, estimasi, dan rekomendasi; jangan mengklaim sesuatu yang belum terjadi.

## Technical Standards

### Voice & Tone

- Nada: tenang, profesional, bersahabat, langsung.
- Gunakan kalimat aktif dan kata kerja.
- Sapa pengguna secukupnya; hindari "Anda" berulang di setiap kalimat.
- Hindari bahasa terlalu formal ("mohon perkenan"), puitis, promosi, atau gaul.
- Hindari tanda seru berlebihan dan emoji di UI operasional.
- Gunakan "kamu" hanya jika suatu saat produk memilih nada akrab; default konsisten "Anda" atau kalimat imperatif.

### Kapitalisasi & Tanda Baca

- Sentence case untuk judul halaman, heading, tombol, label, menu: "Buat pesanan", "Riwayat pembayaran".
- Nama properti/produk: "LaundryOS", "Quality Control", "QRIS", "WhatsApp".
- Akhiri pesan dengan titik jika berupa kalimat; label/tombol tanpa titik.
- Gunakan "…" untuk aksi berjalan: "Menyimpan…", "Memuat…".
- Angka: `Rp75.000`, `5 kg`, `5,25 kg`, `2 pcs`, `23 Des 2026`, `14.30 WIB`.

### Standar per Elemen

| Elemen | Aturan | Contoh |
|---|---|---|
| Page title | Frasa singkat, sentence case | "Pesanan", "Tambah pesanan", "Laporan pendapatan" |
| Page description | 1 kalimat, menjelaskan isi/tindakan | "Kelola pesanan yang masuk dan pantau status pengerjaannya." |
| Section heading | 2–5 kata | "Ringkasan hari ini", "Item pesanan" |
| Button | Kata kerja + objek; spesifik | "Buat pesanan", "Simpan perubahan", "Verifikasi pembayaran" |
| Input label | Nama field jelas | "Nama pelanggan", "Berat aktual (kg)" |
| Placeholder | Contoh, bukan pengganti label | "cth. Budi Santoso" |
| Helper text | Info singkat sebelum error | "Gunakan nomor yang aktif di WhatsApp." |
| Validation | Masalah + cara memperbaiki | "Masukkan nomor telepon yang benar." |
| Error | Apa yang gagal + tindakan | "Pesanan gagal dibuat. Periksa kembali item layanan." |
| Success | Apa yang berhasil | "Pesanan berhasil dibuat." |
| Confirmation | Pertanyaan spesifik + konsekuensi | "Batalkan pesanan ini?" / "Stok akan dikembalikan dan status menjadi Dibatalkan." |
| Empty state | Fakta + langkah berikutnya | "Belum ada pesanan hari ini." / "Buat pesanan pertama." |
| Tooltip | 1 kalimat, definisi singkat | "Estimasi laba = omzet hari ini dikurangi pengeluaran hari ini." |
| Notification | Objek + kejadian + tindakan | "Pesanan LDR-20261223-0001 siap diambil." |
| Dashboard insight | Fakta + periode + pembanding | "Omzet hari ini Rp1.250.000, naik 12% dari kemarin." |
| AI response | Periode + sumber + label estimasi | "Berdasarkan data 1–23 Des 2026, …" |

### Contoh Baik vs Buruk

| Buruk | Lebih baik |
|---|---|
| "Data berhasil diproses oleh sistem aplikasi." | "Pesanan berhasil dibuat." |
| "Apakah Anda yakin ingin melakukan tindakan ini?" | "Batalkan pesanan ini?" |
| "Input tidak valid." | "Masukkan nomor telepon yang benar." |
| "Error 500: Internal Server Error" | "Terjadi kendala di server. Coba lagi beberapa saat lagi." |
| "User tidak ditemukan." | "Akun tidak ditemukan." |
| "Submit" | "Simpan" / "Buat pesanan" |
| "Status: READY_FOR_PICKUP" | "Siap diambil" |
| "Berat aktual wajib diisi!" | "Berat aktual wajib diisi untuk layanan kiloan." |
| "Tidak ada data." | "Belum ada pelanggan. Tambahkan pelanggan untuk mulai membuat pesanan." |

### Konfirmasi & Aksi Berbahaya

- Judul: pertanyaan spesifik, bukan "Konfirmasi".
- Isi: konsekuensi singkat dan apakah dapat dibatalkan.
- Tombol: kata kerja spesifik ("Batalkan pesanan", "Kembalikan dana"), tombol batal "Kembali".
- Untuk reversal: "Kembalikan dana Rp50.000?" / "Pembayaran akan dikoreksi dan status pesanan dihitung ulang. Tindakan ini tercatat di log audit."

### Pesan Error Teknis

- Jangan tampilkan nama constraint, SQL, stack trace, atau kode internal.
- Untuk 403: "Anda tidak memiliki akses ke halaman ini."
- Untuk 404: "Data tidak ditemukan. Mungkin sudah dihapus atau tautannya tidak valid."
- Untuk 409 duplikat: "Pesanan ini sudah tercatat. Muat ulang halaman untuk melihat data terbaru."
- Untuk 429: "Terlalu banyak percobaan. Coba lagi beberapa saat lagi."
- Untuk offline: "Koneksi terputus. Periksa internet Anda lalu coba lagi."

### Glossary

| Istilah UI | Definisi | Jangan gunakan |
|---|---|---|
| Pesanan | Transaksi laundry pelanggan | Order, transaksi (untuk pesanan) |
| Pelanggan | Orang yang mencuci | Customer, klien |
| Layanan | Jenis jasa laundry | Service, produk |
| Item pesanan | Baris layanan dalam pesanan | Order item |
| Kiloan | Layanan berbasis berat kg | Per kg (di label UI) |
| Satuan | Layanan berbasis jumlah item | Per item (di label UI) |
| Berat aktual | Berat hasil timbangan | Berat real, actual weight |
| Estimasi berat | Perkiraan berat sebelum ditimbang | Berat sementara |
| Nota | Bukti transaksi yang dicetak | Receipt, invoice, struk (kecuali konteks cetak) |
| Tahapan | Status proses laundry | Workflow, status enum |
| Quality Control (QC) | Pemeriksaan kualitas sebelum siap diambil | QC check, quality check |
| Pembayaran | Transaksi bayar pelanggan | Payment |
| Lunas | Tagihan sudah dibayar penuh | Paid |
| Belum dibayar | Belum ada pembayaran sah | Unpaid |
| Dibayar sebagian | Sudah ada pembayaran, belum lunas | Partial |
| Dikembalikan | Dana pembayaran dikembalikan | Refund, reversal (di UI) |
| Piutang | Tagihan pelanggan yang belum dibayar | Receivable |
| Pengeluaran | Biaya operasional bisnis | Expense |
| Bahan | Item inventaris laundry | Inventory item (di UI) |
| Stok minimum | Batas peringatan stok | Minimum stock |
| Karyawan | Pengguna internal yang bekerja | Employee, user |
| Peran | Hak akses pengguna (Owner/Admin/Operator) | Role |
| Dasbor | Halaman ringkasan bisnis | Dashboard (di UI) |
| Laporan | Rekap data operasional/keuangan | Report |
| Pengaturan | Konfigurasi bisnis | Settings |
| Log audit | Riwayat aktivitas penting | Audit log (di UI) |
| Jatuh tempo | Batas waktu pesanan selesai | Due date |
| Terlambat | Melewati jatuh tempo | Overdue |
| Siap diambil | Pesanan lolos QC dan siap diambil | Ready for pickup |
| Selesai | Pesanan sudah diserahkan | Completed |
| Dibatalkan | Pesanan dibatalkan dengan alasan | Cancelled |

### Label Status Workflow

`RECEIVED` = Diterima; `SORTING` = Penyortiran; `WASHING` = Pencucian; `DRYING` = Pengeringan; `IRONING` = Penyetrikaan; `QUALITY_CONTROL` = Quality Control; `PACKAGING` = Pengemasan; `READY_FOR_PICKUP` = Siap Diambil; `COMPLETED` = Selesai; `CANCELLED` = Dibatalkan.

## Implementation Guidelines

- Simpan copy di komponen/konstanta terpusat (`features/<domain>/copy.ts` atau `lib/constants/copy.ts`) untuk label berulang.
- Gunakan fungsi format di `lib/utils/format.ts` untuk uang/tanggal/berat; jangan menulis format manual.
- Untuk pesan dinamis, gunakan template yang menyertakan nomor pesanan/nama, bukan kalimat generik.
- AI response: selalu sebutkan periode, sumber data, dan label "Estimasi" untuk angka turunan; jangan mengarang.
- Notifikasi: maksimal 2 kalimat, sertakan entity dan tindakan.

## Business Rules

- Istilah mengikuti glossary di atas.
- Status enum tidak pernah tampil mentah di UI.
- Nominal rupiah memakai format `Rp75.000`.
- Pesan error tidak membocorkan detail keamanan.
- Konfirmasi reversal/cancel menjelaskan dampak.
- Teks "Estimasi" wajib untuk berat estimasi, laba estimasi, dan angka prediktif.

## Security Considerations

- Jangan menyertakan token, password, data pembayaran sensitif, atau detail internal di pesan.
- Pesan 401/403/404 tidak boleh membocorkan keberadaan data.
- Hati-hati dengan teks yang dirender dari input pengguna; tetap escape.

## Performance Considerations

Teks singkat mengurangi beban kognitif dan ukuran bundle. Hindari library i18n berat jika hanya Bahasa Indonesia; siapkan struktur copy yang mudah dilokalkan di masa depan.

## Accessibility Considerations

- Label harus bermakna dan tidak hanya placeholder.
- Pesan error menjelaskan cara memperbaiki, terkait dengan field.
- Hindari "klik di sini"; gunakan teks tautan deskriptif.
- Jangan mengandalkan warna/ikon untuk makna; sertakan teks.
- Singkatan (QC, QR) dijelaskan saat pertama muncul bila perlu.

## Anti-Patterns

- "Data berhasil diproses oleh sistem."
- "Apakah Anda yakin…" tanpa objek.
- "Invalid input", "Error!", "Gagal!" tanpa solusi.
- Menampilkan `READY_FOR_PICKUP`, `PAID`, `PARTIAL` mentah.
- Mencampur "order", "pesanan", "transaksi" untuk hal sama.
- Nada menyalahkan: "Anda memasukkan data yang salah."
- Klaim "laba" tanpa label estimasi.
- Copy promosi di aplikasi operasional.

## Required Workflow

1. Identifikasi elemen dan pengguna.
2. Pilih istilah glossary dan nada.
3. Tulis copy singkat + tindakan.
4. Cek konsistensi dengan halaman lain.
5. Uji dengan screen reader dan mobile.
6. Update glossary bila istilah baru.

## Testing Requirements

- Review copy pada halaman utama dan semua state (loading/empty/error/success).
- Cek tidak ada enum mentah di UI.
- Cek format uang/tanggal/berat.
- Uji error form terbaca screen reader.
- Review glossary oleh `product-manager`/`design-system-lead`.

## Acceptance Criteria

- Semua teks UI berbahasa Indonesia sesuai glossary.
- Tidak ada istilah teknis internal yang tampil.
- Error/empty/confirmation dapat ditindaklanjuti.
- Format angka/tanggal konsisten.
- Tidak ada kontradiksi istilah antar-halaman.

## Deliverables

- Copy UI, konstanta label, format util.
- Update `docs/WRITING_STYLE_GUIDE.md` dan glossary.

## Definition of Done

- Review copy selesai.
- Tidak ada enum mentah/jargon di UI.
- Semua state memiliki copy.
- Glossary sinkron.

## Related Skills

`laundryos-design-system`, `laundryos-accessibility`, `laundryos-dashboard-reports`, `laundryos-ai-assistant`, `laundryos-documentation`.
