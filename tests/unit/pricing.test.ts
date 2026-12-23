import { describe, expect, it } from "vitest";

import {
  calculateItemSubtotal,
  calculateOrderTotals,
} from "@/lib/pricing/calculate";

describe("calculateItemSubtotal", () => {
  it("menghitung layanan kiloan sesuai AC-003", () => {
    expect(
      calculateItemSubtotal({
        pricingType: "PER_KG",
        unitPrice: 7000,
        quantity: 5,
      }),
    ).toBe(35000);
  });

  it("menghitung layanan satuan sesuai AC-003", () => {
    expect(
      calculateItemSubtotal({
        pricingType: "PER_ITEM",
        unitPrice: 20000,
        quantity: 2,
      }),
    ).toBe(40000);
  });

  it("menghitung layanan fixed", () => {
    expect(
      calculateItemSubtotal({
        pricingType: "FIXED",
        unitPrice: 50000,
        quantity: 1,
      }),
    ).toBe(50000);
  });

  it("membulatkan kiloan ROUND_HALF_UP ke rupiah terdekat", () => {
    expect(
      calculateItemSubtotal({
        pricingType: "PER_KG",
        unitPrice: 7000,
        quantity: 5.55,
      }),
    ).toBe(38850);
    expect(
      calculateItemSubtotal({
        pricingType: "PER_KG",
        unitPrice: 10,
        quantity: 0.05,
      }),
    ).toBe(1);
    expect(
      calculateItemSubtotal({
        pricingType: "PER_KG",
        unitPrice: 10,
        quantity: 0.04,
      }),
    ).toBe(0);
  });

  it("menolak quantity non-integer untuk satuan/fixed", () => {
    expect(() =>
      calculateItemSubtotal({
        pricingType: "PER_ITEM",
        unitPrice: 20000,
        quantity: 1.5,
      }),
    ).toThrow();
  });

  it("menolak harga negatif dan quantity tidak positif", () => {
    expect(() =>
      calculateItemSubtotal({
        pricingType: "PER_KG",
        unitPrice: -1,
        quantity: 2,
      }),
    ).toThrow();
    expect(() =>
      calculateItemSubtotal({
        pricingType: "PER_KG",
        unitPrice: 7000,
        quantity: 0,
      }),
    ).toThrow();
  });
});

describe("calculateOrderTotals", () => {
  it("menghitung total = subtotal + biaya tambahan - diskon", () => {
    expect(
      calculateOrderTotals({
        subtotal: 75000,
        discount: 5000,
        additionalCharges: 10000,
      }),
    ).toEqual({ totalAmount: 80000 });
  });

  it("mengizinkan total nol", () => {
    expect(
      calculateOrderTotals({
        subtotal: 10000,
        discount: 10000,
        additionalCharges: 0,
      }),
    ).toEqual({ totalAmount: 0 });
  });

  it("menolak diskon melebihi subtotal + biaya tambahan", () => {
    expect(() =>
      calculateOrderTotals({
        subtotal: 10000,
        discount: 10001,
        additionalCharges: 0,
      }),
    ).toThrow(/Diskon/);
  });

  it("menolak nilai negatif dan non-integer", () => {
    expect(() =>
      calculateOrderTotals({
        subtotal: 10000,
        discount: -1,
        additionalCharges: 0,
      }),
    ).toThrow();
    expect(() =>
      calculateOrderTotals({
        subtotal: 10000.5,
        discount: 0,
        additionalCharges: 0,
      }),
    ).toThrow();
  });
});
