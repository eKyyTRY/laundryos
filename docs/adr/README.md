# Architecture Decision Records (ADR)

Folder ini menyimpan keputusan arsitektur LaundryOS yang tidak boleh berubah tanpa catatan.

## Format Nama

```text
NNNN-judul-singkat.md
```

Contoh: `0001-modular-monolith.md`.

## Template

```markdown
# ADR-NNNN — Judul

- **Status:** Proposed | Accepted | Superseded | Deprecated
- **Tanggal:** YYYY-MM-DD
- **Pemilik:** system-architect
- **Reviewer:** security-engineer, database-engineer, product-manager (sesuai dampak)

## Context
Masalah, batasan, dan alasan keputusan diperlukan.

## Decision
Keputusan yang diambil, termasuk kontrak/schema/token yang berubah.

## Consequences
Dampak positif, negatif, risiko, dan migrasi.

## Alternatives
Alternatif yang dipertimbangkan dan alasan tidak dipilih.

## References
PRD/FR/BR/AC, dokumen, issue/PR.
```

## Aturan

- ADR tidak dihapus; jika berubah, buat ADR baru dengan status `Superseded`.
- Keputusan penting yang wajib ADR: perubahan schema aditif, kontrak API, pola transaksi, design token besar, dependency baru, definisi metrik keuangan, kontrol keamanan, dan aktivasi AI.
- Update `docs/ARCHITECTURE.md` (index ADR) dan `docs/CHANGELOG.md` saat ADR diterima.

## Index

Keputusan yang sudah disetujui pada rilis sistem agent 0.1.0 tercatat di `docs/ARCHITECTURE.md` §13. ADR detail:

- [ADR-0001 — RPC transaksional Fase 2: order, layanan, pelanggan, dan snapshot harga](0001-rpc-transaksional-dan-snapshot-pricing.md)
- [ADR-0002 — Render QR nota memakai library `qrcode`](0002-render-qr-nota-dengan-qrcode.md)
- [ADR-0003 — Workflow, QC gate, dan siklus QR Fase 3](0003-workflow-qc-gate-dan-siklus-qr.md)
- [ADR-0004 — Keuangan dan inventaris transaksional Fase 4](0004-keuangan-dan-inventaris-fase-4.md)
- [ADR-0005 — Agregasi laporan, ekspor PDF/XLSX, dan audit viewer Fase 5](0005-agregasi-laporan-dan-ekspor-fase-5.md)
- [ADR-0006 — Administrasi karyawan, business settings, cron, dan hardening Fase 6](0006-administrasi-karyawan-settings-dan-hardening-fase-6.md)
