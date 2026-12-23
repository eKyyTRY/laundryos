import { describe, expect, it } from "vitest";

import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQuantity,
  formatWeight,
  getInitials,
} from "@/lib/utils/format";

describe("formatCurrency", () => {
  it("memformat rupiah bulat dengan pemisah ribuan Indonesia", () => {
    expect(formatCurrency(35000).replace(/\u00a0/g, " ")).toBe("Rp 35.000");
    expect(formatCurrency(0).replace(/\u00a0/g, " ")).toBe("Rp 0");
    expect(formatCurrency(1250000).replace(/\u00a0/g, " ")).toBe(
      "Rp 1.250.000",
    );
  });
});

describe("formatDate dan formatDateTime", () => {
  it("menampilkan waktu UTC dalam Asia/Jakarta", () => {
    const utcEvening = "2026-12-23T18:00:00.000Z";

    expect(formatDate(utcEvening)).toBe("24 Des 2026");
    expect(formatDateTime(utcEvening)).toBe("24 Des 2026, 01.00 WIB");
  });
});

describe("formatWeight", () => {
  it("memformat berat dengan maksimal dua desimal", () => {
    expect(formatWeight(5)).toBe("5 kg");
    expect(formatWeight(5.5)).toBe("5,5 kg");
    expect(formatWeight(5.256)).toBe("5,26 kg");
  });
});

describe("formatQuantity", () => {
  it("memformat kuantitas stok dengan maksimal dua desimal", () => {
    expect(formatQuantity(10)).toBe("10");
    expect(formatQuantity(2.5)).toBe("2,5");
    expect(formatQuantity(-1.25)).toBe("-1,25");
  });
});

describe("getInitials", () => {
  it("mengambil inisial dari nama", () => {
    expect(getInitials("Budi Santoso")).toBe("BS");
    expect(getInitials("Sari")).toBe("SA");
    expect(getInitials("  ")).toBe("?");
  });
});
