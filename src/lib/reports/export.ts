import "server-only";

import { zipSync, strToU8 } from "fflate";
import PDFDocument from "pdfkit";

import type { BusinessProfile } from "@/services/settings.service";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQuantity,
} from "@/lib/utils/format";

import { formatPeriodLabel } from "./period";
import type {
  ReportColumnKind,
  ReportTable,
  ReportValue,
  ReportView,
} from "./types";

export type ExportFormat = "pdf" | "xlsx";

function formatValueForPdf(value: ReportValue, kind: ReportColumnKind = "text"): string {
  if (value === null || value === undefined) return "—";

  switch (kind) {
    case "currency":
      return typeof value === "number" ? formatCurrency(value) : String(value);
    case "number":
      return typeof value === "number"
        ? new Intl.NumberFormat("id-ID").format(value)
        : String(value);
    case "quantity":
      return typeof value === "number" ? formatQuantity(value) : String(value);
    case "date":
      return formatDate(String(value));
    case "datetime":
      return formatDateTime(String(value));
    default:
      return String(value);
  }
}

function formatKpiValue(kind: "currency" | "number" | "quantity", value: number | null): string {
  if (value === null) return "—";
  if (kind === "currency") return formatCurrency(value);
  if (kind === "quantity") return formatQuantity(value);
  return new Intl.NumberFormat("id-ID").format(value);
}

function formatGeneratedAt(generatedAt: string): string {
  return `${formatDateTime(generatedAt)} WIB`;
}

function buildFilterLines(view: ReportView): string[] {
  return view.filters.map((filter) => `${filter.label}: ${filter.value}`);
}

export function buildReportFilename(view: ReportView, format: ExportFormat): string {
  return `laporan-${view.type}-${view.period.startDate}_${view.period.endDate}.${format}`;
}

export function getExportContentType(format: ExportFormat): string {
  return format === "pdf"
    ? "application/pdf"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

function renderPdfTable(
  doc: PDFKit.PDFDocument,
  table: ReportTable,
  pageWidth: number,
  left: number,
  bottomLimit: number,
): void {
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#111827").text(table.title);
  doc.moveDown(0.35);

  if (table.rows.length === 0) {
    doc
      .font("Helvetica-Oblique")
      .fontSize(9)
      .fillColor("#6b7280")
      .text(table.emptyMessage ?? "Belum ada data pada periode ini.");
    doc.moveDown(0.8);
    return;
  }

  const columnCount = table.columns.length;
  const width = pageWidth / columnCount;
  const fontSize = columnCount > 6 ? 7.5 : columnCount > 4 ? 8.5 : 9;
  const rowHeight = fontSize + 7;

  const drawHeader = () => {
    const y = doc.y;
    doc.save().rect(left, y, pageWidth, rowHeight).fill("#f3f4f6").restore();
    doc.font("Helvetica-Bold").fontSize(fontSize).fillColor("#374151");
    table.columns.forEach((column, index) => {
      const x = left + index * width;
      const align = column.align ?? (column.kind === "currency" || column.kind === "number" || column.kind === "quantity" ? "right" : "left");
      doc.text(column.label, x + 4, y + 4, {
        width: width - 8,
        align,
        lineBreak: false,
        ellipsis: true,
      });
    });
    doc.y = y + rowHeight;
    doc.moveTo(left, doc.y).lineTo(left + pageWidth, doc.y).strokeColor("#d1d5db").lineWidth(0.5).stroke();
  };

  drawHeader();

  for (const row of table.rows) {
    if (doc.y + rowHeight > bottomLimit) {
      doc.addPage();
      doc.y = 40;
      drawHeader();
    }

    const y = doc.y;
    doc.font("Helvetica").fontSize(fontSize).fillColor("#111827");
    table.columns.forEach((column, index) => {
      const x = left + index * width;
      const align = column.align ?? (column.kind === "currency" || column.kind === "number" || column.kind === "quantity" ? "right" : "left");
      doc.text(formatValueForPdf(row[column.key], column.kind), x + 4, y + 4, {
        width: width - 8,
        align,
        lineBreak: false,
        ellipsis: true,
      });
    });
    doc.y = y + rowHeight;
  }

  doc.moveDown(0.8);
}

export function buildPdfReport(view: ReportView, business: BusinessProfile): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 40, bottom: 52, left: 40, right: 40 },
      bufferPages: true,
      info: {
        Title: `${view.title} — ${formatPeriodLabel(view.period)}`,
        Author: business.name,
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 80;
    const left = 40;
    const bottomLimit = doc.page.height - 70;

    // Header bisnis
    doc.font("Helvetica-Bold").fontSize(16).fillColor("#111827").text(business.name);
    const contact = [business.address, business.phone, business.email].filter(Boolean).join(" · ");
    if (contact) {
      doc.font("Helvetica").fontSize(9).fillColor("#4b5563").text(contact);
    }
    doc.moveDown(0.6);
    doc.moveTo(left, doc.y).lineTo(left + pageWidth, doc.y).strokeColor("#111827").lineWidth(1).stroke();
    doc.moveDown(0.8);

    // Judul & metadata
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#111827").text(view.title);
    doc.moveDown(0.3);
    doc.font("Helvetica").fontSize(9.5).fillColor("#374151");
    doc.text(`Periode: ${formatPeriodLabel(view.period)} (${view.period.startDate} s/d ${view.period.endDate})`);
    const filterLines = buildFilterLines(view);
    if (filterLines.length > 0) {
      doc.text(`Filter: ${filterLines.join(" · ")}`);
    }
    doc.text(`Waktu cetak: ${formatGeneratedAt(view.generatedAt)}`);
    doc.moveDown(0.9);

    // KPI
    if (view.kpis.length > 0) {
      doc.font("Helvetica-Bold").fontSize(11).fillColor("#111827").text("Ringkasan");
      doc.moveDown(0.35);
      for (const kpi of view.kpis) {
        if (doc.y + 30 > bottomLimit) {
          doc.addPage();
          doc.y = 40;
        }
        const y = doc.y;
        doc.font("Helvetica").fontSize(9.5).fillColor("#4b5563").text(kpi.label, left, y, {
          width: pageWidth * 0.58,
        });
        doc
          .font("Helvetica-Bold")
          .fontSize(9.5)
          .fillColor("#111827")
          .text(formatKpiValue(kpi.kind, kpi.value), left + pageWidth * 0.6, y, {
            width: pageWidth * 0.4,
            align: "right",
          });
        doc.y = Math.max(doc.y, y + 14);
        if (kpi.hint) {
          doc.font("Helvetica-Oblique").fontSize(8).fillColor("#6b7280").text(kpi.hint, left, doc.y, {
            width: pageWidth,
          });
        }
        doc.moveDown(0.25);
      }
      doc.moveDown(0.6);
    }

    // Tabel
    for (const table of view.tables) {
      if (doc.y + 60 > bottomLimit) {
        doc.addPage();
        doc.y = 40;
      }
      renderPdfTable(doc, table, pageWidth, left, bottomLimit);
    }

    // Nomor halaman
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i += 1) {
      doc.switchToPage(range.start + i);
      const pageNumber = i + 1;
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#6b7280")
        .text(
          `Halaman ${pageNumber} dari ${range.count} · ${business.name} · ${formatGeneratedAt(view.generatedAt)}`,
          left,
          doc.page.height - 40,
          { width: pageWidth, align: "center", lineBreak: false },
        );
    }

    doc.end();
  });
}

// ---------------------------------------------------------------------------
// XLSX (OOXML minimal, aman tanpa formula)
// ---------------------------------------------------------------------------

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function columnLetter(index: number): string {
  let current = index + 1;
  let result = "";
  while (current > 0) {
    const remainder = (current - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    current = Math.floor((current - 1) / 26);
  }
  return result;
}

type SheetCell = {
  value: ReportValue;
  numeric?: boolean;
  bold?: boolean;
};

function cellXml(ref: string, cell: SheetCell): string {
  const style = cell.bold ? ' s="1"' : ' s="0"';
  if (cell.value === null || cell.value === undefined || cell.value === "") {
    return `<c r="${ref}"${style}/>`;
  }
  if (cell.numeric && typeof cell.value === "number" && Number.isFinite(cell.value)) {
    return `<c r="${ref}"${style}><v>${cell.value}</v></c>`;
  }
  return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(cell.value))}</t></is></c>`;
}

function sheetXml(rows: SheetCell[][], columnWidths: number[]): string {
  const cols = columnWidths.length
    ? `<cols>${columnWidths
        .map(
          (width, index) =>
            `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
        )
        .join("")}</cols>`
    : "";

  const body = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((cell, cellIndex) => cellXml(`${columnLetter(cellIndex)}${rowIndex + 1}`, cell))
        .join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${body}</sheetData></worksheet>`;
}

function sanitizeSheetName(name: string, used: Set<string>): string {
  const base = name.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet";
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffixText = ` (${suffix})`;
    candidate = `${base.slice(0, 31 - suffixText.length)}${suffixText}`;
    suffix += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function tableToSheet(table: ReportTable): { name: string; rows: SheetCell[][]; widths: number[] } {
  const header: SheetCell[] = table.columns.map((column) => ({
    value: column.label,
    bold: true,
  }));
  const rows: SheetCell[][] = [header];

  if (table.rows.length === 0) {
    rows.push([{ value: table.emptyMessage ?? "Belum ada data pada periode ini." }]);
  } else {
    for (const row of table.rows) {
      rows.push(
        table.columns.map((column) => {
          const value = row[column.key] ?? null;
          const numeric =
            column.kind === "currency" ||
            column.kind === "number" ||
            column.kind === "quantity";
          if (numeric) {
            return { value, numeric: true };
          }
          return { value: value === null ? null : String(value) };
        }),
      );
    }
  }

  const widths = table.columns.map((column) => {
    if (column.kind === "currency" || column.kind === "datetime") return 22;
    if (column.kind === "number" || column.kind === "quantity" || column.kind === "date") return 15;
    return 26;
  });

  return { name: table.title, rows, widths };
}

export function buildXlsxReport(view: ReportView, business: BusinessProfile): Buffer {
  const usedNames = new Set<string>();
  const sheets: { name: string; rows: SheetCell[][]; widths: number[] }[] = [];

  const summaryRows: SheetCell[][] = [
    [{ value: business.name, bold: true }],
    [{ value: view.title, bold: true }],
    [{ value: "Periode", bold: true }, { value: `${view.period.startDate} s/d ${view.period.endDate}` }],
  ];
  for (const filter of view.filters) {
    summaryRows.push([{ value: filter.label, bold: true }, { value: filter.value }]);
  }
  summaryRows.push([{ value: "Waktu cetak", bold: true }, { value: formatGeneratedAt(view.generatedAt) }]);
  summaryRows.push([]);
  summaryRows.push([{ value: "Metrik", bold: true }, { value: "Nilai", bold: true }, { value: "Keterangan", bold: true }]);
  for (const kpi of view.kpis) {
    summaryRows.push([
      { value: kpi.label },
      { value: kpi.value, numeric: true },
      { value: kpi.hint ?? "" },
    ]);
  }
  sheets.push({
    name: sanitizeSheetName("Ringkasan", usedNames),
    rows: summaryRows,
    widths: [34, 24, 44],
  });

  for (const table of view.tables) {
    const sheet = tableToSheet(table);
    sheets.push({
      ...sheet,
      name: sanitizeSheetName(sheet.name, usedNames),
    });
  }

  const workbookSheets = sheets
    .map(
      (sheet, index) =>
        `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
    )
    .join("");

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${workbookSheets}</sheets></workbook>`;

  const stylesRelId = sheets.length + 1;
  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
    .map(
      (_sheet, index) =>
        `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
    )
    .join("")}<Relationship Id="rId${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE5E7EB"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
    .map(
      (_sheet, index) =>
        `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("")}</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(contentTypes),
    "_rels/.rels": strToU8(rootRels),
    "xl/workbook.xml": strToU8(workbookXml),
    "xl/_rels/workbook.xml.rels": strToU8(workbookRels),
    "xl/styles.xml": strToU8(stylesXml),
  };

  sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(
      sheetXml(sheet.rows, sheet.widths),
    );
  });

  const zipped = zipSync(files, { level: 6 });
  return Buffer.from(zipped);
}

export async function buildReportExport(
  view: ReportView,
  format: ExportFormat,
  business: BusinessProfile,
): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
  const buffer =
    format === "pdf"
      ? await buildPdfReport(view, business)
      : buildXlsxReport(view, business);

  return {
    buffer,
    filename: buildReportFilename(view, format),
    contentType: getExportContentType(format),
  };
}
