import { describe, expect, it } from "vitest";

import {
  employeeActivityQuerySchema,
  employeeCreateSchema,
  employeeListQuerySchema,
  employeeStatusSchema,
  employeeUpdateSchema,
} from "@/lib/validations/employee";
import {
  receiptFormatSchema,
  settingsMapSchema,
  settingsUpdateSchema,
} from "@/lib/validations/settings";

const ROLE_ID = "11111111-1111-4111-8111-111111111111";
const TEMPLATE_ID = "22222222-2222-4222-8222-222222222222";

describe("employee schemas", () => {
  it("normalisasi email dan nama saat membuat karyawan", () => {
    const parsed = employeeCreateSchema.parse({
      email: "  Staff@Laundry.ID ",
      full_name: "  Siti Aminah ",
      phone: " 0812 ",
      role_id: ROLE_ID,
    });
    expect(parsed.email).toBe("staff@laundry.id");
    expect(parsed.full_name).toBe("Siti Aminah");
    expect(parsed.phone).toBe("0812");
  });

  it("menolak email, nama, dan role tidak valid", () => {
    expect(
      employeeCreateSchema.safeParse({
        email: "bukan-email",
        full_name: "Siti",
        role_id: ROLE_ID,
      }).success,
    ).toBe(false);
    expect(
      employeeCreateSchema.safeParse({
        email: "siti@laundry.id",
        full_name: "A",
        role_id: ROLE_ID,
      }).success,
    ).toBe(false);
    expect(
      employeeCreateSchema.safeParse({
        email: "siti@laundry.id",
        full_name: "Siti",
        role_id: "bukan-uuid",
      }).success,
    ).toBe(false);
  });

  it("validasi update karyawan dan status kepegawaian", () => {
    expect(
      employeeUpdateSchema.safeParse({
        full_name: "Siti Aminah",
        phone: "",
        role_id: ROLE_ID,
        employment_status: "ON_LEAVE",
        reason: "Cuti",
      }).success,
    ).toBe(true);
    expect(
      employeeUpdateSchema.safeParse({
        full_name: "Siti Aminah",
        role_id: ROLE_ID,
        employment_status: "FIRED",
      }).success,
    ).toBe(false);
    expect(
      employeeUpdateSchema.safeParse({
        full_name: "Siti Aminah",
        role_id: ROLE_ID,
        employment_status: "ACTIVE",
        reason: "x".repeat(501),
      }).success,
    ).toBe(false);
  });

  it("validasi status akun dan query daftar/aktivitas", () => {
    expect(
      employeeStatusSchema.safeParse({ is_active: false, reason: "Resign" })
        .success,
    ).toBe(true);
    expect(employeeStatusSchema.safeParse({ is_active: "false" }).success).toBe(
      false,
    );
    const list = employeeListQuerySchema.parse({});
    expect(list.page).toBe(1);
    expect(list.limit).toBe(20);
    expect(
      employeeListQuerySchema.safeParse({ is_active: "maybe" }).success,
    ).toBe(false);
    const activity = employeeActivityQuerySchema.parse({
      start_date: "2026-01-01",
      end_date: "2026-01-31",
    });
    expect(activity.page).toBe(1);
    expect(
      employeeActivityQuerySchema.safeParse({ start_date: "01-01-2026" })
        .success,
    ).toBe(false);
  });
});

describe("settings schemas", () => {
  const validSettings = {
    "business.name": "Laundry Bersih",
    "business.address": "Jl. Melati No. 1",
    "business.phone": "021-123",
    "business.email": "info@laundry.id",
    "order.number_format": "LDR-{YYYYMMDD}-{SEQ:4}",
    "order.default_due_hours": 48,
    "notifications.due_soon_hours": 24,
    "receipt.format": {
      paper: "80mm",
      show_logo: true,
      show_qr: true,
      footer: "Terima kasih",
    },
    "qc.default_template_id": TEMPLATE_ID,
  };

  it("menerima pengaturan lengkap dan menormalisasi email", () => {
    const parsed = settingsUpdateSchema.parse({
      settings: { ...validSettings, "business.email": " INFO@LAUNDRY.ID " },
      reason: "Uji",
    });
    expect(parsed.settings["business.email"]).toBe("info@laundry.id");
    expect(parsed.settings["order.number_format"]).toBe(
      "LDR-{YYYYMMDD}-{SEQ:4}",
    );
    expect(parsed.reason).toBe("Uji");
  });

  it("menerima template QC null dan format nomor tanpa tanggal", () => {
    expect(
      settingsMapSchema.safeParse({
        "qc.default_template_id": null,
        "order.number_format": "INV-{SEQ:5}",
        "business.email": "",
      }).success,
    ).toBe(true);
  });

  it("menolak key tidak dikenal dan objek kosong", () => {
    expect(
      settingsMapSchema.safeParse({ "hacker.key": "x" }).success,
    ).toBe(false);
    expect(settingsMapSchema.safeParse({}).success).toBe(false);
  });

  it("menolak nilai di luar batas untuk setiap key", () => {
    const invalidCases: Array<Record<string, unknown>> = [
      { "business.name": "   " },
      { "business.name": "a".repeat(121) },
      { "business.address": "a".repeat(501) },
      { "business.phone": "1".repeat(31) },
      { "business.email": "bukan-email" },
      { "order.number_format": "LDR-{YYYYMMDD}" },
      { "order.number_format": "LDR-{SEQ:0}" },
      { "order.number_format": "LDR-{YYYYMMDD}-{SEQ:4}" + "x".repeat(20) },
      { "order.default_due_hours": 0 },
      { "order.default_due_hours": 721 },
      { "order.default_due_hours": 1.5 },
      { "notifications.due_soon_hours": 0 },
      { "notifications.due_soon_hours": 169 },
      { "qc.default_template_id": "bukan-uuid" },
    ];
    for (const payload of invalidCases) {
      expect(settingsMapSchema.safeParse(payload).success).toBe(false);
    }
  });

  it("validasi ketat receipt.format", () => {
    expect(
      receiptFormatSchema.safeParse({
        paper: "58mm",
        show_logo: false,
        show_qr: true,
        footer: "Terima kasih",
      }).success,
    ).toBe(true);
    expect(
      receiptFormatSchema.safeParse({
        paper: "A4",
        show_logo: true,
        show_qr: true,
        footer: "",
      }).success,
    ).toBe(false);
    expect(
      receiptFormatSchema.safeParse({
        paper: "80mm",
        show_logo: true,
        show_qr: true,
        footer: "",
        extra: "x",
      }).success,
    ).toBe(false);
    expect(
      receiptFormatSchema.safeParse({
        paper: "80mm",
        show_logo: "ya",
        show_qr: true,
        footer: "",
      }).success,
    ).toBe(false);
    expect(
      receiptFormatSchema.safeParse({
        paper: "80mm",
        show_logo: true,
        show_qr: true,
        footer: "a".repeat(201),
      }).success,
    ).toBe(false);
  });

  it("menolak alasan terlalu panjang", () => {
    expect(
      settingsUpdateSchema.safeParse({
        settings: validSettings,
        reason: "x".repeat(501),
      }).success,
    ).toBe(false);
  });
});
