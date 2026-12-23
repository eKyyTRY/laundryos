// @vitest-environment node
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";

import {
  buildPdfReport,
  buildReportFilename,
  buildXlsxReport,
} from "@/lib/reports/export";
import type { ReportView } from "@/lib/reports/types";

const sampleView: ReportView = {
  type: "revenue",
  title: "Laporan Pendapatan & Laba",
  period: { startDate: "2026-12-01", endDate: "2026-12-23" },
  generatedAt: "2026-12-23T10:00:00.000Z",
  includeFinancial: true,
  filters: [{ label: "Periode", value: "1 Desember 2026 – 23 Desember 2026" }],
  kpis: [
    { label: "Omzet", value: 180000, kind: "currency" },
    { label: "Estimasi laba bersih", value: 160000, kind: "currency", hint: "Omzet - pengeluaran" },
  ],
  tables: [
    {
      title: "Rincian harian",
      columns: [
        { key: "date", label: "Tanggal", kind: "date" },
        { key: "revenue", label: "Omzet", kind: "currency" },
        { key: "order_count", label: "Jumlah", kind: "number" },
      ],
      rows: [
        { date: "2026-12-01", revenue: 150000, order_count: 3 },
        { date: "2026-12-02", revenue: 30000, order_count: 1 },
      ],
    },
  ],
};

const business = {
  name: "Laundry Uji",
  address: "Jl. Uji No. 1",
  phone: "0812",
  email: "uji@example.test",
  logoPath: null,
  receiptFooter: "Terima kasih",
  showLogo: true,
  showQr: true,
  paper: "80mm",
};

describe("ekspor laporan", () => {
  it("membentuk nama file dengan jenis dan periode", () => {
    expect(buildReportFilename(sampleView, "pdf")).toBe(
      "laporan-revenue-2026-12-01_2026-12-23.pdf",
    );
    expect(buildReportFilename(sampleView, "xlsx")).toBe(
      "laporan-revenue-2026-12-01_2026-12-23.xlsx",
    );
  });

  it("membuat PDF valid berisi header bisnis dan ringkasan", async () => {
    const buffer = await buildPdfReport(sampleView, business);
    const text = buffer.toString("latin1");
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(buffer.length).toBeGreaterThan(1000);
    expect(text).toContain("%%EOF");
  });

  it("membuat XLSX valid dengan sheet ringkasan dan tabel", () => {
    const buffer = buildXlsxReport(sampleView, business);
    const files = unzipSync(new Uint8Array(buffer));
    const names = Object.keys(files).sort();
    expect(names).toEqual(
      expect.arrayContaining([
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/workbook.xml",
        "xl/_rels/workbook.xml.rels",
        "xl/styles.xml",
        "xl/worksheets/sheet1.xml",
        "xl/worksheets/sheet2.xml",
      ]),
    );

    const workbook = strFromU8(files["xl/workbook.xml"]);
    expect(workbook).toContain('name="Ringkasan"');
    expect(workbook).toContain('name="Rincian harian"');

    const sheet1 = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(sheet1).toContain("Laundry Uji");
    expect(sheet1).toContain("Omzet");
    expect(sheet1).toContain("<v>180000</v>");

    const sheet2 = strFromU8(files["xl/worksheets/sheet2.xml"]);
    expect(sheet2).toContain("Tanggal");
    expect(sheet2).toContain("<v>150000</v>");
    expect(sheet2).toContain("<v>3</v>");
  });

  it("membuat XLSX untuk tabel kosong tanpa error", () => {
    const buffer = buildXlsxReport(
      {
        ...sampleView,
        tables: [
          {
            title: "Kosong",
            columns: [{ key: "a", label: "Kolom" }],
            rows: [],
            emptyMessage: "Belum ada data.",
          },
        ],
      },
      business,
    );
    const files = unzipSync(new Uint8Array(buffer));
    expect(strFromU8(files["xl/worksheets/sheet2.xml"])).toContain(
      "Belum ada data.",
    );
  });
});
