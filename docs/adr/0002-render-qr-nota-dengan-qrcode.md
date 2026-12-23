# ADR-0002 — Render QR nota memakai library `qrcode`

- **Status:** Accepted
- **Tanggal:** 2026-12-23
- **Pemilik:** system-architect
- **Reviewer:** security-engineer, frontend-engineer

## Context

Halaman cetak nota (`/orders/:id/receipt`) perlu menampilkan QR dari `qr_payload` yang dibentuk server dari token terenkripsi. Sebelumnya belum ada library QR terpasang; menulis encoder QR sendiri tidak aman dan tidak sepadan.

## Decision

- Menambahkan dependency `qrcode` (server-side) beserta `@types/qrcode` untuk merender `qr_payload` menjadi SVG di server (`QRCode.toString(payload, { type: "svg" })`), lalu menyisipkannya di halaman nota.
- `qr_payload` hanya dibentuk setelah otorisasi `orders.view` + `payments.view`; token tidak pernah dikirim ke client sebagai data mentah selain payload URL scan yang memang untuk QR.
- Library hanya dipakai di server component nota; tidak menambah bundle client.

## Consequences

- Nota dapat dicetak/disimpan PDF dengan QR yang dapat dipindai.
- Bertambah satu dependency runtime (`qrcode`) dan satu dev dependency (`@types/qrcode`); sudah dicek `npm audit` 0 vulnerability saat pemasangan.
- Jika kelak QR di-rotate/revoke, halaman nota otomatis tidak menampilkan QR karena `qr_payload` null saat `revoked_at` terisi.

## Alternatives

- Menampilkan payload sebagai teks: ditolak karena tidak memenuhi kebutuhan QR pada nota.
- Library QR berbasis canvas di client: ditolak karena menambah bundle client dan tidak diperlukan.

## References

- `PRD.md` §11 (QR & nota), stack library QR
- `docs/API.md` §6.4
- `src/lib/qr/token.ts`, `src/app/(print)/orders/[id]/receipt/page.tsx`
