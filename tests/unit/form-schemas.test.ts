import { describe, expect, it } from "vitest";

import { toSearchRecord, firstParam } from "@/lib/utils/search-params";
import { customerFormSchema } from "@/lib/validations/customer";
import { orderFormSchema } from "@/lib/validations/order";
import { serviceFormSchema } from "@/lib/validations/service";

const customerId = "11111111-1111-4111-8111-111111111111";
const serviceId = "22222222-2222-4222-8222-222222222222";

describe("customerFormSchema", () => {
  it("menerima data valid dan menolak nama terlalu pendek", () => {
    expect(
      customerFormSchema.safeParse({
        name: "Budi",
        phone: "0812",
        address: "",
        notes: "",
      }).success,
    ).toBe(true);
    expect(
      customerFormSchema.safeParse({
        name: "B",
        phone: "",
        address: "",
        notes: "",
      }).success,
    ).toBe(false);
  });
});

describe("serviceFormSchema", () => {
  const base = {
    name: "Cuci Kiloan",
    description: "",
    category: "Kiloan",
    pricing_type: "PER_KG" as const,
    current_price: "7000",
    minimum_quantity: "1",
    estimated_duration_hours: "48",
    reason: "",
  };

  it("menerima angka bulat rupiah dan desimal 2 digit", () => {
    expect(serviceFormSchema.safeParse(base).success).toBe(true);
    expect(
      serviceFormSchema.safeParse({
        ...base,
        minimum_quantity: "1.25",
      }).success,
    ).toBe(true);
  });

  it("menolak harga berdesimal dan tipe harga tidak dikenal", () => {
    expect(
      serviceFormSchema.safeParse({ ...base, current_price: "7000.5" })
        .success,
    ).toBe(false);
    expect(
      serviceFormSchema.safeParse({ ...base, current_price: "7.000" }).success,
    ).toBe(false);
    expect(
      serviceFormSchema.safeParse({ ...base, pricing_type: "GRATIS" }).success,
    ).toBe(false);
    expect(
      serviceFormSchema.safeParse({ ...base, minimum_quantity: "1.234" })
        .success,
    ).toBe(false);
  });
});

describe("orderFormSchema", () => {
  const base = {
    customer_id: customerId,
    order_date: "2026-12-23T10:00",
    due_date: "",
    estimated_weight: "2.5",
    actual_weight: "",
    discount: "0",
    additional_charges: "500",
    notes: "",
    internal_notes: "",
    reason: "",
    items: [{ service_id: serviceId, quantity: "2.5", notes: "" }],
  };

  it("menerima pesanan valid dengan berat desimal", () => {
    expect(orderFormSchema.safeParse(base).success).toBe(true);
  });

  it("menolak tanpa item, jumlah nol, atau format angka salah", () => {
    expect(orderFormSchema.safeParse({ ...base, items: [] }).success).toBe(
      false,
    );
    expect(
      orderFormSchema.safeParse({
        ...base,
        items: [{ service_id: serviceId, quantity: "0", notes: "" }],
      }).success,
    ).toBe(false);
    expect(
      orderFormSchema.safeParse({ ...base, discount: "1.000" }).success,
    ).toBe(false);
    expect(
      orderFormSchema.safeParse({ ...base, estimated_weight: "2.555" }).success,
    ).toBe(false);
    expect(
      orderFormSchema.safeParse({ ...base, customer_id: "" }).success,
    ).toBe(false);
    expect(
      orderFormSchema.safeParse({
        ...base,
        order_date: "bukan-tanggal",
      }).success,
    ).toBe(false);
  });
});

describe("search params helper", () => {
  it("mengambil nilai pertama dan membuang nilai kosong", () => {
    expect(firstParam(["a", "b"])).toBe("a");
    expect(
      toSearchRecord({
        search: "budi",
        status: ["WASHING", "DRYING"],
        is_active: "",
        page: undefined,
      }),
    ).toEqual({ search: "budi", status: "WASHING" });
  });
});
