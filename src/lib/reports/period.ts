import { AppError } from "@/lib/errors";

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const MAX_REPORT_RANGE_DAYS = 366;

function parseDateOnlyParts(value: string): [number, number, number] | null {
  const match = DATE_ONLY_RE.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return [year, month, day];
}

export function isValidDateOnly(value: string): boolean {
  return parseDateOnlyParts(value) !== null;
}

export function addDays(date: string, days: number): string {
  const parts = parseDateOnlyParts(date);
  if (!parts) {
    throw new AppError("VALIDATION_ERROR", 400, "Format tanggal tidak valid.");
  }

  const base = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function jakartaToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") map[part.type] = part.value;
  }

  return `${map.year}-${map.month}-${map.day}`;
}

export function firstDayOfMonth(date: string): string {
  if (!isValidDateOnly(date)) {
    throw new AppError("VALIDATION_ERROR", 400, "Format tanggal tidak valid.");
  }
  return `${date.slice(0, 7)}-01`;
}

export function inclusiveDayCount(startDate: string, endDate: string): number {
  const start = parseDateOnlyParts(startDate);
  const end = parseDateOnlyParts(endDate);
  if (!start || !end) {
    throw new AppError("VALIDATION_ERROR", 400, "Format tanggal tidak valid.");
  }

  const startMs = Date.UTC(start[0], start[1] - 1, start[2]);
  const endMs = Date.UTC(end[0], end[1] - 1, end[2]);
  return Math.round((endMs - startMs) / 86_400_000) + 1;
}

export type ReportPeriod = {
  startDate: string;
  endDate: string;
};

export function resolveReportPeriod(
  input: { start_date?: string; end_date?: string },
  now: Date = new Date(),
): ReportPeriod {
  const today = jakartaToday(now);
  const endDate = input.end_date || today;
  const startDate = input.start_date || firstDayOfMonth(endDate);

  if (!isValidDateOnly(startDate) || !isValidDateOnly(endDate)) {
    throw new AppError("VALIDATION_ERROR", 400, "Format tanggal tidak valid.");
  }
  if (startDate > endDate) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Tanggal mulai tidak boleh melebihi tanggal akhir.",
    );
  }

  const days = inclusiveDayCount(startDate, endDate);
  if (days > MAX_REPORT_RANGE_DAYS) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      `Rentang laporan maksimal ${MAX_REPORT_RANGE_DAYS} hari.`,
    );
  }

  return { startDate, endDate };
}

export function resolveTrendPeriod(now: Date = new Date()): ReportPeriod {
  const endDate = jakartaToday(now);
  return { startDate: addDays(endDate, -29), endDate };
}

export function formatPeriodLabel(period: ReportPeriod): string {
  const format = (value: string) => {
    const date = new Date(`${value}T12:00:00+07:00`);
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  };

  return `${format(period.startDate)} – ${format(period.endDate)}`;
}
