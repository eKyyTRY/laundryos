# Checklist UAT LaundryOS

**Tujuan:** memverifikasi alur nyata bersama OWNER, ADMIN, dan OPERATOR sebelum go-live.  
**Cara pakai:** jalankan di staging dengan data uji terkontrol; centang hanya bila hasil teramati. Catat tanggal, penguji, dan temuan.

## Persiapan

- [ ] Migration + seed staging terpasang; bucket `qc-photos` (private) dan `business-assets` (public read) tersedia.
- [ ] `.env` staging lengkap termasuk `QR_TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, `APP_URL`.
- [ ] Akun owner pertama dibuat; password kuat dan hanya diketahui owner.
- [ ] Backup staging tersedia sebelum pengujian.

## OWNER

- [ ] Login/logout dan reset password berfungsi.
- [ ] `/employees`: tambah karyawan ADMIN dan OPERATOR (email undangan/reset diterima, tanpa password default).
- [ ] Edit karyawan: ubah nama/telepon/role/status kepegawaian; audit log mencatat old/new.
- [ ] Nonaktifkan karyawan → login berikutnya ditolak; aktifkan kembali → dapat login setelah reset password.
- [ ] Guard: OWNER tidak dapat menonaktifkan diri sendiri; OWNER aktif terakhir tidak dapat dinonaktifkan/didemote.
- [ ] Reset password karyawan mengirim tautan; karyawan dapat menetapkan password baru.
- [ ] `/employees/[id]`: ringkasan aktivitas dan riwayat audit dengan filter tanggal tampil benar.
- [ ] `/settings`: ubah identitas bisnis, format nomor pesanan, jatuh tempo default, batas pengingat, template QC default, format nota (58/80mm, logo, QR, footer), alasan perubahan; tersimpan dan teraudit.
- [ ] Format nomor pesanan baru berlaku untuk pesanan baru; nomor pesanan lama tidak berubah.
- [ ] Upload logo PNG/JPEG/WebP < 1 MB berhasil; SVG/oversize/format palsu ditolak; hapus logo berfungsi.
- [ ] Nota cetak mengikuti ukuran kertas, logo, QR, dan footer; pengaturan `notifications.due_soon_hours` memengaruhi pengingat.
- [ ] `/dashboard`, `/reports`, `/audit` menampilkan data sesuai role OWNER.

## ADMIN

- [ ] Tidak dapat membuka `/employees`, `/settings`, `/audit` (403).
- [ ] Dapat membuat/mengubah pesanan, pelanggan, layanan (lihat), pembayaran (catat/verifikasi), pengeluaran, QC.
- [ ] Laporan operasional tampil tanpa nominal finansial; laporan keuangan ditolak.
- [ ] Tidak dapat melakukan reversal pembayaran atau mengubah role/permission.

## OPERATOR

- [ ] Dapat melihat pesanan, pelanggan, layanan, antrean operasional, dan scan QR.
- [ ] Dapat melakukan transisi workflow sesuai urutan dan mengisi QC.
- [ ] QC gate memblokir transisi ke PACKAGING/READY_FOR_PICKUP/COMPLETED sebelum lulus.
- [ ] Tidak dapat membuka modul keuangan, laporan, karyawan, pengaturan, audit.

## Alur Kritis & Integritas

- [ ] Buat pesanan kiloan & satuan: harga snapshot, berat aktual, diskon, biaya tambahan, total benar.
- [ ] Pembayaran tunai langsung verified; QRIS/transfer pending tidak dihitung sampai diverifikasi; overpayment ditolak.
- [ ] Reversal OWNER beralasan mengurangi kas dan mengembalikan status bayar; audit tercatat.
- [ ] Stok: transaksi masuk/keluar/penyesuaian memengaruhi stok & average cost; low stock memicu notifikasi; kebijakan stok negatif hanya OWNER.
- [ ] QR: scan valid membuka pesanan; rotate/revoke membuat token lama tidak berlaku.
- [ ] Ekspor laporan PDF dan XLSX terbuka benar di desktop dan angkanya sama dengan tampilan.
- [ ] Cron `/api/cron/reminders` dengan secret valid membuat notifikasi tanpa duplikat; secret salah ditolak 401.

## Non-Fungsional

- [ ] Halaman utama nyaman di smartphone (360px), tablet (768px), desktop (1280px); touch target ≥ 44px.
- [ ] Navigasi keyboard dan fokus terlihat; error form terbaca; kontras memadai.
- [ ] Loading, empty, error, dan success state tampil di halaman utama.
- [ ] `GET /api/health` mengembalikan status ok; log tidak memuat token/password/PII.

## Keputusan UAT

- Penguji OWNER: __________________  Tanggal: __________  Hasil: LULUS / PERLU PERBAIKAN
- Penguji ADMIN: __________________  Tanggal: __________  Hasil: LULUS / PERLU PERBAIKAN
- Penguji OPERATOR: _______________  Tanggal: __________  Hasil: LULUS / PERLU PERBAIKAN
- Catatan temuan: _____________________________________________________________
