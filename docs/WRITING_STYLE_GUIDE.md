# Writing Style Guide LaundryOS

**Status:** Approved  
**Authority:** `design-system-lead`  
**Sumber terkait:** `docs/DESIGN_SYSTEM.md`, `.agents/skills/laundryos-ux-writing/SKILL.md`

## 1. Tujuan

Panduan ini memastikan seluruh teks antarmuka LaundryOS menggunakan Bahasa Indonesia yang jelas, singkat, manusiawi, dan konsisten.

## 2. Voice & Tone

- **Jelas** — satu kalimat, satu maksud.
- **Singkat** — buang kata yang tidak menambah makna.
- **Manusiawi** — seperti rekan kerja yang membantu.
- **Konsisten** — satu istilah untuk satu konsep.
- **Dapat ditindaklanjuti** — error dan empty state memberi langkah berikutnya.
- **Jujur** — bedakan fakta, estimasi, dan rekomendasi.

Nada: tenang, profesional, bersahabat, langsung. Hindari bahasa terlalu formal, puitis, promosi, gaul, atau robotik.

## 3. Aturan Umum

1. Gunakan kalimat aktif dan kata kerja.
2. Sentence case untuk judul, heading, tombol, label, menu: "Buat pesanan", "Riwayat pembayaran".
3. Nama produk/istilah khusus: "LaundryOS", "Quality Control", "QRIS".
4. Label/tombol tanpa titik; kalimat pesan diakhiri titik.
5. Gunakan "…" untuk proses berjalan: "Menyimpan…", "Memuat…".
6. Hindari tanda seru berlebihan dan emoji di UI operasional.
7. Jangan tampilkan nama enum mentah (`READY_FOR_PICKUP`, `PAID`).
8. Jangan tampilkan istilah internal (`entity`, `payload`, `record`, `fetch`, `constraint`).
9. Jangan menyalahkan pengguna ("Anda salah memasukkan…").
10. Jangan menjanjikan hal yang belum terjadi ("Pembayaran langsung masuk").

## 4. Standar per Elemen

| Elemen | Aturan | Contoh |
|---|---|---|
| Page title | Frasa singkat | "Pesanan", "Tambah pesanan", "Laporan pendapatan" |
| Page description | 1 kalimat | "Kelola pesanan yang masuk dan pantau status pengerjaannya." |
| Section heading | 2–5 kata | "Ringkasan hari ini", "Item pesanan" |
| Button | Kata kerja + objek | "Buat pesanan", "Simpan perubahan", "Verifikasi pembayaran" |
| Input label | Nama field | "Nama pelanggan", "Berat aktual (kg)" |
| Placeholder | Contoh, bukan label | "cth. Budi Santoso" |
| Helper text | Info singkat | "Gunakan nomor yang aktif di WhatsApp." |
| Validation | Masalah + perbaikan | "Masukkan nomor telepon yang benar." |
| Error | Apa gagal + tindakan | "Pesanan gagal dibuat. Periksa kembali item layanan." |
| Success | Apa berhasil | "Pesanan berhasil dibuat." |
| Confirmation | Pertanyaan spesifik + konsekuensi | "Batalkan pesanan ini?" |
| Empty state | Fakta + langkah | "Belum ada pesanan hari ini. Buat pesanan pertama." |
| Tooltip | Definisi singkat | "Estimasi laba = omzet hari ini dikurangi pengeluaran hari ini." |
| Notification | Objek + kejadian + tindakan | "Pesanan LDR-20261223-0001 siap diambil." |
| Dashboard insight | Fakta + periode + pembanding | "Omzet hari ini Rp1.250.000, naik 12% dari kemarin." |
| AI response | Periode + sumber + label estimasi | "Berdasarkan data 1–23 Des 2026, …" |

## 5. Contoh Baik vs Buruk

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
| "Transaksi gagal, silakan hubungi administrator." | "Pembayaran gagal disimpan. Coba lagi atau hubungi owner." |

## 6. Konfirmasi & Aksi Berbahaya

- Judul: pertanyaan spesifik, bukan "Konfirmasi".
- Isi: konsekuensi singkat, apakah dapat dibatalkan.
- Tombol: kata kerja spesifik; tombol batal "Kembali".

Contoh:

```text
Batalkan pesanan ini?
Pesanan akan ditandai Dibatalkan dan tidak dihitung dalam omzet. Pembayaran yang sudah masuk perlu dikembalikan secara terpisah.
[Kembali] [Batalkan pesanan]
```

```text
Kembalikan dana Rp50.000?
Pembayaran akan dikoreksi dan status pesanan dihitung ulang. Tindakan ini tercatat di log audit.
[Kembali] [Kembalikan dana]
```

## 7. Pesan Error Teknis

| Kondisi | Pesan |
|---|---|
| 401 | "Sesi Anda berakhir. Silakan masuk kembali." |
| 403 | "Anda tidak memiliki akses ke halaman ini." |
| 404 | "Data tidak ditemukan. Mungkin sudah dihapus atau tautannya tidak valid." |
| 409 duplikat | "Pesanan ini sudah tercatat. Muat ulang halaman untuk melihat data terbaru." |
| 422 aturan bisnis | "Pesanan tidak dapat diproses. Periksa kembali data yang dimasukkan." |
| 429 | "Terlalu banyak percobaan. Coba lagi beberapa saat lagi." |
| Offline | "Koneksi terputus. Periksa internet Anda lalu coba lagi." |
| Error umum | "Terjadi kendala. Coba lagi beberapa saat lagi." |

Jangan pernah menampilkan SQL, stack trace, nama constraint, atau token.

## 8. Format Angka, Uang, Tanggal

- Uang: `Rp75.000` (tanpa spasi, tanpa desimal).
- Berat: `5 kg`; desimal `5,25 kg`.
- Quantity: `2 pcs`.
- Tanggal: `23 Des 2026`; dengan waktu `23 Des 2026, 14.30 WIB`.
- Persentase: `12%`.
- Nomor pesanan: `LDR-20261223-0001`.
- Gunakan `Intl.NumberFormat('id-ID')` dan `Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta' })`.

## 9. Glossary

| Istilah UI | Definisi | Jangan gunakan |
|---|---|---|
| Pesanan | Transaksi laundry pelanggan | Order, transaksi (untuk pesanan) |
| Pelanggan | Orang yang mencuci | Customer, klien |
| Layanan | Jenis jasa laundry | Service, produk |
| Item pesanan | Baris layanan dalam pesanan | Order item |
| Kiloan | Layanan berbasis berat kg | Per kg (di label UI) |
| Satuan | Layanan berbasis jumlah item | Per item (di label UI) |
| Berat aktual | Berat hasil timbangan | Berat real, actual weight |
| Estimasi berat | Perkiraan sebelum ditimbang | Berat sementara |
| Nota | Bukti transaksi cetak | Receipt, invoice, struk |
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
| Peran | Hak akses pengguna | Role |
| Dasbor | Halaman ringkasan bisnis | Dashboard (di UI) |
| Laporan | Rekap data operasional/keuangan | Report |
| Pengaturan | Konfigurasi bisnis | Settings |
| Log audit | Riwayat aktivitas penting | Audit log (di UI) |
| Jatuh tempo | Batas waktu pesanan selesai | Due date |
| Terlambat | Melewati jatuh tempo | Overdue |
| Siap diambil | Pesanan lolos QC dan siap diambil | Ready for pickup |
| Selesai | Pesanan sudah diserahkan | Completed |
| Dibatalkan | Pesanan dibatalkan dengan alasan | Cancelled |

## 10. Label Status Workflow

| Enum | Label UI |
|---|---|
| `RECEIVED` | Diterima |
| `SORTING` | Penyortiran |
| `WASHING` | Pencucian |
| `DRYING` | Pengeringan |
| `IRONING` | Penyetrikaan |
| `QUALITY_CONTROL` | Quality Control |
| `PACKAGING` | Pengemasan |
| `READY_FOR_PICKUP` | Siap Diambil |
| `COMPLETED` | Selesai |
| `CANCELLED` | Dibatalkan |

## 11. Label Pembayaran

| Enum | Label UI |
|---|---|
| `UNPAID` | Belum dibayar |
| `PARTIAL` | Dibayar sebagian |
| `PAID` | Lunas |
| `REFUNDED` | Dikembalikan |
| `PENDING` (verification) | Menunggu verifikasi |
| `VERIFIED` | Terverifikasi |
| `REJECTED` | Ditolak |

## 12. Copy AI Assistant

- Selalu sebutkan periode: "Berdasarkan data 1–23 Des 2026…"
- Sebutkan sumber: "Sumber: laporan pembayaran dan pengeluaran."
- Bedakan: "Fakta", "Estimasi", "Rekomendasi".
- Jika data kurang: "Data untuk periode tersebut belum tersedia."
- Jangan mengarang angka atau tindakan.
- Jangan menyebut prompt internal atau kredensial.

## 13. Review

- Setiap halaman baru wajib direview `design-system-lead`.
- Istilah baru ditambahkan ke glossary sebelum dipakai luas.
- Perubahan copy yang memengaruhi perilaku harus disinkronkan dengan test dan dokumentasi.
