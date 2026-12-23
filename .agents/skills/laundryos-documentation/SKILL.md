---
name: laundryos-documentation
description: Standar dokumentasi LaundryOS untuk ADR, changelog, glossary, sinkronisasi dokumen, release note, dan kepemilikan dokumentasi.
---

# LaundryOS Documentation

## Skill Name

`laundryos-documentation`

## Description

Skill ini mengatur cara menulis, memperbarui, dan meninjau dokumentasi LaundryOS agar selalu sinkron dengan implementasi dan keputusan produk.

## Purpose

Menjadi memori jangka panjang proyek: keputusan dapat ditelusuri, onboarding cepat, dan tidak ada kontradiksi antara PRD, kode, dan dokumen.

## Project Context

Dokumen utama: `PRD.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/API.md`, `docs/DESIGN_SYSTEM.md`, `docs/TYPOGRAPHY.md`, `docs/ANIMATION_GUIDELINES.md`, `docs/WRITING_STYLE_GUIDE.md`, `docs/AI_ASSISTANT.md`, `docs/SECURITY.md`, `docs/TESTING.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`. Bahasa Indonesia; istilah teknis lazim dipertahankan.

## Scope and Responsibilities

Mencakup:

- Struktur dan gaya dokumentasi.
- ADR.
- Changelog dan release note.
- Sinkronisasi dokumen saat perubahan.
- Glossary dan tautan.
- Review dokumentasi.

Tidak mencakup copy UI (lihat `laundryos-ux-writing`) atau kode fitur.

## Core Principles

1. **Single source of truth** — satu topik punya satu dokumen utama; dokumen lain menautkan.
2. **Docs as code** — dokumentasi berubah dalam perubahan yang sama dengan kode.
3. **Decision records** — keputusan penting punya ADR, bukan hanya tersebar di chat.
4. **Audience-aware** — engineer, QA, product, dan operator mendapat kejelasan sesuai kebutuhan.
5. **Concise** — tabel dan contoh lebih baik daripada paragraf panjang.
6. **No secrets/PII** — dokumentasi tidak memuat kredensial atau data pribadi.
7. **Traceability** — setiap perilaku dapat dilacak ke FR/BR/AC.

## Technical Standards

### Struktur Dokumen

Setiap dokumen teknis memiliki:

- Judul dan status (Draft/Approved/Superseded).
- Tujuan dan scope.
- Isi dengan heading hierarkis.
- Tautan ke dokumen terkait.
- Tanggal/perubahan terakhir bila relevan.

### ADR

- Lokasi: `docs/adr/NNNN-judul-singkat.md`.
- Format: Context, Decision, Consequences, Alternatives, Status, Date, Owner.
- Wajib untuk: perubahan schema aditif, kontrak API, pola transaksi, design token besar, dependency baru, perubahan metrik keuangan, keputusan keamanan.
- Status: Proposed, Accepted, Superseded, Deprecated.
- ADR tidak dihapus; jika berubah, buat ADR baru yang men-supersede.

### Changelog

- Format Keep a Changelog: Added, Changed, Fixed, Security, Deprecated, Removed.
- Versi mengikuti semver produk; tanggal `YYYY-MM-DD`.
- Setiap perubahan perilaku, schema, API, desain, atau keamanan dicatat.
- Release note menyertakan dampak ke pengguna dan langkah migrasi.

### Sinkronisasi

| Perubahan | Dokumen wajib diperbarui |
|---|---|
| Scope/fitur | `PRD.md` (jika disetujui), roadmap, changelog |
| Schema/RPC/index | `docs/DATABASE.md`, tipe generated, ADR |
| Endpoint/error | `docs/API.md` |
| Metrik keuangan | `docs/ARCHITECTURE.md`/`docs/DATABASE.md`, ADR |
| Token/komponen | `docs/DESIGN_SYSTEM.md` |
| Font/skala | `docs/TYPOGRAPHY.md` |
| Motion | `docs/ANIMATION_GUIDELINES.md` |
| Copy/glossary | `docs/WRITING_STYLE_GUIDE.md` |
| Keamanan/permission | `docs/SECURITY.md` |
| Test/QA | `docs/TESTING.md` |
| AI | `docs/AI_ASSISTANT.md`, ADR, changelog |
| Rilis | `docs/CHANGELOG.md`, roadmap |

### Release Note

- Ringkasan nilai bisnis.
- Daftar perubahan utama.
- Perubahan breaking/migrasi.
- Langkah verifikasi pasca-rilis.
- Known issues.

## Implementation Guidelines

- Gunakan Bahasa Indonesia yang jelas; pertahankan istilah teknis (migration, RPC, RLS, idempotency).
- Tautan relatif yang valid; jangan tautan mati.
- Tabel untuk perbandingan, daftar bernomor untuk langkah.
- Contoh kode harus dapat dijalankan atau jelas sebagai ilustrasi.
- Jangan mendokumentasikan fitur yang belum ada sebagai aktif; tandai "Future/Opsional".
- Perbarui `README.md` bila struktur folder berubah.
- Gunakan `docs/CHANGELOG.md` untuk mencatat perubahan sistem agent/skill juga.

## Business Rules

- AI Assistant harus selalu ditandai opsional pasca-MVP sampai scope diubah.
- Definisi metrik keuangan harus identik di dokumen dan kode.
- Status/istilah mengikuti glossary.
- PRD tidak diubah tanpa persetujuan `product-manager`.

## Security Considerations

- Jangan menulis secret, token, service key, atau data pribadi.
- Contoh env hanya placeholder.
- Dokumentasi keamanan tidak boleh membocorkan detail yang memudahkan eksploitasi tanpa kontrol; gunakan deskripsi kontrol, bukan payload nyata.
- Tautan ke dashboard internal tidak disertakan kredensial.

## Performance Considerations

Dokumentasi yang ringkas dan terstruktur mengurangi waktu pencarian. Hindari duplikasi besar; gunakan tautan. Jaga agar `AGENTS.md` dan `README.md` tidak membengkak.

## Accessibility Considerations

Gunakan heading hierarkis, teks tautan deskriptif, tabel dengan header jelas, dan alt text untuk diagram/gambar. Dokumen harus dapat dibaca screen reader.

## Anti-Patterns

- Dokumentasi usang setelah perubahan kode.
- Menyalin seluruh isi PRD ke banyak dokumen.
- ADR tanpa konsekuensi/alternatif.
- Changelog hanya "update".
- Menulis fitur future sebagai fitur aktif.
- Tautan mati.
- Secret/PII di contoh.

## Required Workflow

1. Identifikasi perubahan dan dokumen terdampak.
2. Update dokumen sumber terlebih dahulu (ADR bila keputusan).
3. Sinkronkan dokumen turunan dan tautan.
4. Tambahkan changelog.
5. Review akurasi dengan pemilik domain.
6. Cek tautan/heading.

## Testing Requirements

- Link check markdown.
- Cek heading dan frontmatter skill.
- Review silang: minimal satu agent lain memverifikasi akurasi.
- Cek tidak ada secret/PII dengan pola scan.
- Pastikan definisi angka/status konsisten dengan kode/test.

## Acceptance Criteria

- Semua perubahan perilaku terdokumentasi.
- ADR dibuat untuk keputusan penting.
- Changelog lengkap.
- Tidak ada tautan mati/kontradiksi.
- Tidak ada secret/PII.

## Deliverables

- Dokumen terbarui, ADR, changelog, release note.
- Laporan link/secret check.

## Definition of Done

- Review pemilik domain selesai.
- Dokumen sinkron dengan implementasi.
- Tautan valid.
- Changelog dan ADR lengkap.

## Related Skills

`laundryos-ux-writing`, `laundryos-architecture`, `laundryos-api`, `laundryos-database`, `laundryos-devops`.
