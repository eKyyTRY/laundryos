# ADR-0003 — Workflow, QC gate, dan siklus QR Fase 3

- **Status:** Accepted
- **Tanggal:** 2026-12-23
- **Pemilik:** system-architect
- **Reviewer:** backend-engineer, database-engineer, security-engineer, product-manager

## Context

Fase 3 — Laundry Operations membutuhkan transisi status yang tidak bisa dilewati, koreksi owner yang tercatat, gate quality control sebelum pengemasan, QR yang dapat dirotasi/dicabut, template QC yang dapat diubah, serta notifikasi internal tanpa menambah jalur mutasi baru di luar service layer.

Aturan PRD yang relevan:

- Urutan status wajib berurutan; `RECEIVED -> SORTING` untuk pesanan kiloan mensyaratkan `actual_weight`.
- QC wajib `PASSED` sebelum `PACKAGING`, `READY_FOR_PICKUP`, dan `COMPLETED`.
- Setiap perubahan status menulis `order_status_histories` dengan aktor dan waktu.
- Pembatalan dan koreksi owner wajib beralasan.
- QR token acak, di-hash untuk lookup, dan dienkripsi untuk reprint.

## Decision

1. **Workflow melalui RPC transaksional**
   - `public.transition_order_status` hanya mengizinkan tepat satu langkah maju dalam urutan workflow, menolak `CANCELLED`, memvalidasi berat aktual untuk pesanan kiloan pada `RECEIVED -> SORTING`, dan memeriksa QC gate.
   - `public.correct_order_status` khusus pemegang `workflow.correct` (OWNER), wajib alasan, menolak pesanan `CANCELLED` dan status tujuan yang sama, serta tetap tunduk pada QC gate.
   - Kedua RPC menulis `order_status_histories` dan `audit_logs` dalam transaksi yang sama; koreksi mencatat catatan riwayat `Koreksi owner: <alasan>`.

2. **Gate QC di database**
   - Helper `private.assert_qc_passed(order_id)` dipanggil oleh RPC workflow dan koreksi untuk tujuan `PACKAGING`, `READY_FOR_PICKUP`, dan `COMPLETED`.
   - `public.start_quality_check` memilih template aktif dengan prioritas template spesifik layanan item pertama, fallback template global, lalu menyalin snapshot label dan `is_required_snapshot`.
   - `public.submit_quality_check` mewajibkan semua item wajib terisi, menentukan `FAILED` bila ada item wajib gagal, menolak perubahan setelah `PASSED`, dan mengirim notifikasi `QC_FAILED` ke pembuat pesanan.

3. **Siklus hidup QR**
   - `resolve_order_qr` hanya menerima `token_hash` dari QR yang belum dicabut, mencatat audit scan, dan tidak mengembalikan PII.
   - `rotate_order_qr` mengganti hash dan ciphertext (QR lama otomatis tidak berlaku); `revoke_order_qr` bersifat idempoten.
   - Token asli tetap hanya ada di server saat pembuatan/rotasi; database menyimpan hash dan ciphertext.

4. **Notifikasi internal**
   - Helper `private.notify_users_with_permission(...)` membuat notifikasi untuk seluruh profil aktif pemegang permission terkait, dengan opsi mengecualikan pelaku.
   - Trigger `orders_notify_new` mengirim `ORDER_RECEIVED` setelah insert order tanpa menduplikasi logika `create_order`.
   - `generate_order_reminders` membuat notifikasi `ORDER_DUE_SOON`/`ORDER_OVERDUE` milik pemanggil maksimal sekali per order per hari (`Asia/Jakarta`).

5. **Semua RPC** memakai `SECURITY DEFINER SET search_path = ''`, `revoke all ... from public`, dan `grant execute ... to authenticated, service_role`.

## Consequences

- Transisi status, QC gate, dan riwayat tidak dapat dilewati lewat panggilan API langsung; service layer tetap memanggil RPC yang sama dengan route handler.
- Template QC yang diubah hanya memengaruhi pemeriksaan baru karena item disalin sebagai snapshot.
- Notifikasi `ORDER_RECEIVED` dan `ORDER_READY_FOR_PICKUP` otomatis dibuat di database; service tidak perlu menulis ulang.
- Foto QC disimpan di bucket private `qc-photos` dan diakses melalui signed URL berumur pendek; bucket perlu dibuat saat provisioning Supabase.
- Konsistensi angka dan status tetap terpusat di database; pengujian semantik menggunakan PGlite karena Docker tidak tersedia di lingkungan pengembangan saat ini.

## Alternatives

- **Transisi status di service layer saja:** ditolak karena gate QC dan riwayat harus atomik dengan update order dan tetap aman bila ada pemanggil lain.
- **Menghapus QR lama lalu membuat baris baru saat rotasi:** ditolak karena `order_qr_codes.order_id` unik dan audit riwayat QR lebih jelas dengan pembaruan baris + `generated_at`.
- **Notifikasi ditulis di service:** ditolak untuk event yang berasal dari trigger insert order agar tidak ada duplikasi antara `create_order` dan trigger.

## References

- `PRD.md` §7–§8 (workflow, QC, QR, notifikasi)
- `docs/DATABASE.md` §4.10, §8
- `docs/API.md` §6.5, §6.9, §6.12
- Migration `supabase/migrations/20261223000006_phase3_workflow_qc_rpcs.sql`
- `.agents/skills/laundryos-workflow/SKILL.md`, `laundryos-quality-control/SKILL.md`, `laundryos-qr-receipt/SKILL.md`, `laundryos-notifications-audit/SKILL.md`
