import { describe, expect, it } from "vitest";

import {
  addDays,
  firstDayOfMonth,
  formatPeriodLabel,
  inclusiveDayCount,
  isValidDateOnly,
  jakartaToday,
  resolveReportPeriod,
  resolveTrendPeriod,
} from "@/lib/reports/period";
import { jakartaDayRangeToUtc } from "@/lib/utils/date";

describe("periode laporan Asia/Jakarta", () => {
  it("menghitung hari ini berdasarkan Asia/Jakarta, bukan UTC", () => {
    // 2026-12-23 18:00 UTC = 2026-12-24 01:00 WIB
    expect(jakartaToday(new Date("2026-12-23T18:00:00.000Z"))).toBe(
      "2026-12-24",
    );
    expect(jakartaToday(new Date("2026-12-23T16:59:59.000Z"))).toBe(
      "2026-12-23",
    );
  });

  it("batas hari WIB dikonversi ke rentang UTC half-open", () => {
    const range = jakartaDayRangeToUtc("2026-12-24", "2026-12-24");
    expect(range.startIso).toBe("2026-12-23T17:00:00.000Z");
    expect(range.endIso).toBe("2026-12-24T17:00:00.000Z");
  });

  it("default laporan adalah bulan berjalan sampai hari ini", () => {
    const now = new Date("2026-12-23T18:00:00.000Z");
    expect(resolveReportPeriod({}, now)).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-24",
    });
  });

  it("hanya end_date mengisi start dari awal bulan end_date", () => {
    expect(resolveReportPeriod({ end_date: "2026-02-15" })).toEqual({
      startDate: "2026-02-01",
      endDate: "2026-02-15",
    });
  });

  it("menolak tanggal terbalik, format salah, dan rentang lebih dari 366 hari", () => {
    expect(() =>
      resolveReportPeriod({ start_date: "2026-12-10", end_date: "2026-12-09" }),
    ).toThrow(/tidak boleh melebihi/);
    expect(() =>
      resolveReportPeriod({ start_date: "2026-02-31", end_date: "2026-03-01" }),
    ).toThrow(/Format tanggal/);
    expect(() =>
      resolveReportPeriod({ start_date: "2025-01-01", end_date: "2026-01-02" }),
    ).toThrow(/366 hari/);
    expect(
      resolveReportPeriod({ start_date: "2025-01-01", end_date: "2026-01-01" })
        .endDate,
    ).toBe("2026-01-01");
  });

  it("trend dashboard mencakup 30 hari termasuk hari ini", () => {
    const now = new Date("2026-12-23T10:00:00.000Z");
    expect(resolveTrendPeriod(now)).toEqual({
      startDate: "2026-11-24",
      endDate: "2026-12-23",
    });
  });
});

describe("helper tanggal laporan", () => {
  it("validasi tanggal dan operasi hari", () => {
    expect(isValidDateOnly("2024-02-29")).toBe(true);
    expect(isValidDateOnly("2026-02-29")).toBe(false);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(firstDayOfMonth("2026-12-24")).toBe("2026-12-01");
    expect(inclusiveDayCount("2026-12-01", "2026-12-01")).toBe(1);
    expect(inclusiveDayCount("2026-12-01", "2026-12-31")).toBe(31);
  });

  it("label periode dalam Bahasa Indonesia", () => {
    expect(
      formatPeriodLabel({ startDate: "2026-12-01", endDate: "2026-12-24" }),
    ).toBe("1 Desember 2026 – 24 Desember 2026");
  });
});
