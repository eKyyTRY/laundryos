import { describe, expect, it } from "vitest";

import {
  cancelOrderSchema,
  orderCreateSchema,
  orderListQuerySchema,
  orderUpdateSchema,
} from "@/lib/validations/order";
import {
  jakartaDayRangeToUtc,
  parseJakartaDateTime,
  toJakartaDateInput,
} from "@/lib/utils/date";

const CUSTOMER_ID = "11111111-1111-4111-8111-111111111111";
const SERVICE_ID = "22222222-2222-4222-8222-222222222222";

describe("orderCreateSchema", () => {
  it("menerima payload minimal dan mengisi diskon/biaya tambahan dengan 0", () => {
    const result = orderCreateSchema.safeParse({
      customer_id: CUSTOMER_ID,
      items: [{ service_id: SERVICE_ID, quantity: 5 }],
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.discount).toBe(0);
      expect(result.data.additional_charges).toBe(0);
      expect(result.data.estimated_weight).toBeUndefined();
    }
  });

  it("menolak pesanan tanpa item dan item quantity 0", () => {
    expect(
      orderCreateSchema.safeParse({
        customer_id: CUSTOMER_ID,
        items: [],
      }).success,
    ).toBe(false);

    expect(
      orderCreateSchema.safeParse({
        customer_id: CUSTOMER_ID,
        items: [{ service_id: SERVICE_ID, quantity: 0 }],
      }).success,
    ).toBe(false);
  });

  it("menolak berat lebih dari 2 desimal dan nilai negatif", () => {
    expect(
      orderCreateSchema.safeParse({
        customer_id: CUSTOMER_ID,
        estimated_weight: "5.555",
        items: [{ service_id: SERVICE_ID, quantity: 5.5 }],
      }).success,
    ).toBe(false);

    expect(
      orderCreateSchema.safeParse({
        customer_id: CUSTOMER_ID,
        discount: "-1000",
        items: [{ service_id: SERVICE_ID, quantity: 1 }],
      }).success,
    ).toBe(false);
  });

  it("menerima datetime-local dan menormalkan string kosong", () => {
    const result = orderCreateSchema.safeParse({
      customer_id: CUSTOMER_ID,
      order_date: "2026-12-23T10:30",
      due_date: "",
      estimated_weight: "",
      discount: "",
      additional_charges: "5000",
      items: [{ service_id: SERVICE_ID, quantity: "5", notes: "" }],
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.order_date).toBe("2026-12-23T10:30");
      expect(result.data.due_date).toBeUndefined();
      expect(result.data.estimated_weight).toBeUndefined();
      expect(result.data.discount).toBe(0);
      expect(result.data.additional_charges).toBe(5000);
      expect(result.data.items[0].notes).toBeUndefined();
    }
  });
});

describe("orderUpdateSchema dan cancelOrderSchema", () => {
  it("update menerima reason opsional", () => {
    const result = orderUpdateSchema.safeParse({
      customer_id: CUSTOMER_ID,
      items: [{ service_id: SERVICE_ID, quantity: 2 }],
      reason: "Koreksi berat",
    });
    expect(result.success).toBe(true);
  });

  it("cancel wajib alasan minimal 3 karakter", () => {
    expect(cancelOrderSchema.safeParse({ reason: "" }).success).toBe(false);
    expect(cancelOrderSchema.safeParse({ reason: "ab" }).success).toBe(false);
    expect(
      cancelOrderSchema.safeParse({ reason: "Pelanggan membatalkan" }).success,
    ).toBe(true);
  });
});

describe("orderListQuerySchema", () => {
  it("memberi default page, limit, dan sort", () => {
    const result = orderListQuerySchema.parse({});
    expect(result.page).toBe(1);
    expect(result.limit).toBe(20);
    expect(result.sort).toBe("order_date:desc");
  });

  it("menolak sort di luar allowlist dan limit di atas 100", () => {
    expect(orderListQuerySchema.safeParse({ sort: "total_amount;drop" }).success).toBe(
      false,
    );
    expect(orderListQuerySchema.safeParse({ limit: "101" }).success).toBe(false);
  });

  it("mengubah string kosong menjadi undefined", () => {
    const result = orderListQuerySchema.parse({
      status: "",
      customer_id: "",
      start_date: "",
    });
    expect(result.status).toBeUndefined();
    expect(result.customer_id).toBeUndefined();
    expect(result.start_date).toBeUndefined();
  });
});

describe("date utils Asia/Jakarta", () => {
  it("menginterpretasikan datetime-local sebagai Asia/Jakarta", () => {
    expect(parseJakartaDateTime("2026-12-23T10:30")?.toISOString()).toBe(
      "2026-12-23T03:30:00.000Z",
    );
  });

  it("mengonversi ISO ke input datetime-local Jakarta", () => {
    expect(toJakartaDateInput("2026-12-23T18:30:00.000Z")).toBe(
      "2026-12-24T01:30",
    );
  });

  it("membentuk rentang UTC half-open untuk filter tanggal", () => {
    const range = jakartaDayRangeToUtc("2026-12-23", "2026-12-23");
    expect(range.startIso).toBe("2026-12-22T17:00:00.000Z");
    expect(range.endIso).toBe("2026-12-23T17:00:00.000Z");
  });
});
