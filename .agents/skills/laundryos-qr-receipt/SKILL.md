---
name: laundryos-qr-receipt
description: Standar QR Code dan nota LaundryOS untuk token acak aman, hash dan enkripsi, scan terautentikasi, revoke/rotate, pencetakan QR, serta receipt PDF yang konsisten.
---

# LaundryOS QR & Receipt

## Skill Name

`laundryos-qr-receipt`

## Description

Skill ini mengatur pembuatan, penyimpanan, pencetakan, pemindaian, dan pencabutan token QR pesanan, serta pembuatan nota/receipt yang dapat dicetak.

## Purpose

Memungkinkan pencarian dan pembaruan pesanan lewat QR dengan aman tanpa membocorkan data pribadi atau pembayaran, serta menghasilkan nota yang akurat dan konsisten.

## Project Context

Setiap pesanan memiliki satu QR unik yang mengarah ke halaman internal detail pesanan. QR hanya dapat digunakan oleh pengguna terautentikasi. Nota memuat identitas bisnis, nomor pesanan, item, total, pembayaran, dan QR. Bahasa nota: Indonesia.

## Scope and Responsibilities

Mencakup:

- Generate token QR dan QR image.
- Simpan `token_hash` dan `token_ciphertext`.
- Endpoint retrieve/rotate QR, resolve token, dan halaman scan.
- Scanner kamera + fallback manual.
- Revoke/rotate token.
- Generate receipt PDF/print.
- Audit akses/rotate/cetak.

Tidak mencakup pembayaran atau workflow itu sendiri.

## Core Principles

1. **Opaque token** — token acak minimal 256-bit, base64url; bukan ID pesanan.
2. **No PII in QR** — QR hanya berisi URL internal + token.
3. **Hash for lookup, encrypt for reprint** — `token_hash` SHA-256 untuk lookup; `token_ciphertext` AES-256-GCM untuk mencetak ulang.
4. **Authenticated resolution** — resolve wajib sesi aktif + permission; tanpa sesi tidak ada data.
5. **Generic failure** — token invalid/revoked/unknown mengembalikan pesan sama, tanpa data.
6. **Revocable** — token dapat dicabut/dirotasi; token lama langsung tidak berlaku.
7. **Receipt accuracy** — nota mengambil data tersimpan, bukan hitung ulang dari client.

## Technical Standards

### Token & QR

- Token: `crypto.randomBytes(32).toString('base64url')` (43 karakter).
- `token_hash = sha256(token)` hex; UNIQUE.
- `token_ciphertext = "v1." + iv + "." + authTag + "." + ciphertext` (base64url) dengan AES-256-GCM dan `QR_TOKEN_ENCRYPTION_KEY` (32 byte, server-only).
- QR payload: `${APP_URL}/scan/qr?token=${encodeURIComponent(token)}`.
- QR image: library QR server-side/client-side yang mendukung error correction level M; ukuran cetak minimal 2.5×2.5 cm; sediakan teks nomor pesanan di bawah QR.
- Token tidak boleh muncul di log, analytics, error message, atau halaman list.
- Rotasi: update baris `order_qr_codes` yang sama dengan hash/ciphertext baru, `generated_at=now()`, `revoked_at=null`; token lama otomatis invalid. Revoke: set `revoked_at=now()`.

### Endpoint

| Endpoint | Akses | Fungsi |
|---|---|---|
| `GET /orders/:id/qr` | OWNER/ADMIN (cetak), OPERATOR tidak | Ambil token dari ciphertext, kembalikan payload/QR |
| `POST /orders/:id/qr/rotate` | OWNER/ADMIN | Rotasi token, audit |
| `POST /orders/:id/qr/revoke` | OWNER | Cabut token, audit |
| `GET /orders/qr/:token` | Semua user aktif dengan `qr.scan` | Resolve ke detail order terbatas sesuai role |
| `GET /orders/:id/receipt` | OWNER/ADMIN | PDF/HTML nota |

### Resolve Flow

1. Terima token dari path/query; batasi panjang.
2. Hash token; cari `order_qr_codes` dengan `token_hash` dan `revoked_at is null`.
3. Jika tidak ada -> `404` generik "QR tidak valid".
4. Ambil order + field sesuai role; operator hanya field operasional.
5. Catat audit `order.qr.resolve` (tanpa token) bila perlu.
6. Kembalikan detail atau redirect ke halaman order.

### Receipt

- Sumber data: order, order_items snapshot, payments (verified dihitung; pending ditampilkan sebagai "Menunggu verifikasi" tanpa mengurangi sisa tagihan), business_settings, QR.
- Isi: logo (jika ada), nama bisnis, alamat, telepon, nomor pesanan, tanggal masuk, due date, pelanggan, item (nama, qty, harga, subtotal), subtotal, diskon, biaya tambahan, total, pembayaran (metode, jumlah, status), sisa tagihan, catatan, QR, footer.
- Format mengikuti `receipt.format` (show_logo, show_qr, footer, paper size default 80mm thermal atau A4).
- Generate PDF di server; font di-embed; jangan memakai screenshot.
- Nomor dan total tidak boleh dihitung ulang di client.
- Cetak ulang memakai data terkini yang tersimpan; cantumkan "Dicetak ulang" bila bukan cetak pertama (opsional, audit).

## Implementation Guidelines

- Generate QR row di transaksi `create_order`; token dienkripsi sebelum insert.
- Jangan pernah mengirim `token_ciphertext` ke client; hanya payload QR yang diperlukan.
- Scanner: gunakan kamera via `getUserMedia`/library QR; minta izin; sediakan input manual token/nomor pesanan; tampilkan error kamera yang jelas.
- Halaman scan harus mobile-first, memiliki fallback tanpa kamera, dan tidak memerlukan desktop.
- PDF dibuat via route handler dengan `Content-Type: application/pdf` dan `Content-Disposition: inline/attachment`.
- Untuk thermal printer, sediakan layout 80mm; untuk A4, layout invoice.
- Audit `order.receipt.print` (oleh siapa, order mana, waktu) tanpa menyimpan isi nota.

## Business Rules

- FR-007: setiap pesanan memiliki QR unik; QR tidak memuat PII/pembayaran.
- Token sulit ditebak dan hanya untuk sesi terautentikasi.
- Invalid/revoked token tidak boleh mengekspos data.
- AC-005 terpenuhi.
- Operator dapat scan dan update status sesuai permission, tetapi tidak melihat data pembayaran.
- Nota harus menampilkan status pembayaran terkini dan sisa tagihan.

## Security Considerations

- `QR_TOKEN_ENCRYPTION_KEY` hanya server; rotasi kunci memerlukan strategi re-enkripsi/versi.
- Jangan menaruh token di URL yang direferensikan pihak ketiga/analytics; set `Referrer-Policy: no-referrer` pada halaman scan.
- Rate limit resolve QR untuk mencegah enumerasi.
- Token invalid, revoked, dan tidak ada harus memberi respons seragam.
- Jangan menampilkan detail order sebelum sesi + permission lolos.
- PDF: escape semua teks; jangan render HTML dari input pengguna tanpa sanitasi.
- Audit rotate/revoke/print.

## Performance Considerations

- Lookup via unique index `token_hash`.
- QR image di-cache di memori/CDN hanya jika tidak memuat token sensitif; lebih aman generate on-demand.
- PDF generation streaming untuk nota; jangan blokir event loop.
- Scanner hanya memuat library kamera di client saat halaman scan dibuka.

## Accessibility Considerations

- Scanner menyediakan alternatif input manual dan pencarian nomor pesanan.
- Tombol "Cetak" dan "Unduh PDF" berlabel jelas.
- QR memiliki teks nomor pesanan di sekitarnya; jangan hanya mengandalkan gambar.
- Halaman scan dapat digunakan dengan keyboard dan screen reader; error kamera diumumkan.

## Anti-Patterns

- QR berisi `order_id`, nomor telepon, atau total pembayaran.
- Menyimpan token plaintext di database.
- Resolve QR tanpa autentikasi.
- Token deterministik dari nomor pesanan.
- Menampilkan data order berbeda untuk token invalid vs revoked.
- Mencetak QR dari token yang sudah dirotasi/dicabut.
- Nota menghitung ulang total di browser.
- PDF berisi HTML mentah dari catatan pelanggan tanpa escape.

## Required Workflow

1. Implementasi token helper (generate, hash, encrypt, decrypt) + test.
2. Integrasikan generate QR di create order.
3. Implementasi endpoint retrieve/rotate/revoke/resolve + audit.
4. Implementasi halaman scan + fallback.
5. Implementasi receipt PDF + print.
6. Test AC-005, keamanan token, dan tampilan mobile.

## Testing Requirements

- Unit: token panjang/entropi, hash konsisten, enkripsi/dekripsi roundtrip, ciphertext berbeda untuk token sama.
- Integration: create order menghasilkan QR; resolve valid mengembalikan order benar.
- Security: tanpa sesi 401, token invalid/revoked 404 generik, operator tidak melihat pembayaran.
- Rotate: token lama invalid, token baru valid.
- Receipt: total/item sesuai snapshot; PDF dapat dibuka; teks pengguna ter-escape.
- E2E: scan QR -> detail order -> update status sesuai izin.

## Acceptance Criteria

- AC-005 terpenuhi.
- QR tidak mengandung PII; token tidak dapat ditebak.
- Token invalid/revoked tidak membocorkan data.
- Reprint dan rotate berfungsi.
- Nota akurat dan dapat dicetak di mobile/desktop.
- Audit rotate/revoke/print tersedia.

## Deliverables

- Helper token/QR, endpoint, halaman scan, komponen scanner, receipt PDF.
- Test unit/integration/E2E.
- Update `docs/API.md`, `docs/SECURITY.md`, changelog.

## Definition of Done

- Test keamanan QR dan receipt lulus.
- Review `security-engineer` selesai.
- QR dapat dipindai di perangkat nyata/mobile.
- Tidak ada token/PII di log atau QR.
- Dokumen diperbarui.

## Related Skills

`laundryos-order-pricing`, `laundryos-workflow`, `laundryos-security`, `laundryos-api`, `laundryos-frontend-architecture`, `laundryos-accessibility`.
