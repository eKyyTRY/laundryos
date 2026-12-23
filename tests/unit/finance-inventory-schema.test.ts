import { describe, expect, it } from "vitest";

import { expenseCancelSchema, expenseSaveSchema } from "@/lib/validations/expense";
import {
  inventoryItemSaveSchema,
  inventoryTransactionSchema,
} from "@/lib/validations/inventory";
import {
  paymentCreateSchema,
  paymentRejectSchema,
  paymentReverseSchema,
} from "@/lib/validations/payment";

const categoryId = "33333333-3333-4333-8333-333333333333";

describe("paymentCreateSchema", () => {
  const base = {
    payment_method: "CASH" as const,
    amount: "5000",
    reference_number: "",
    notes: "",
  };

  it("menerima nominal bulat rupiah dan metode valid", () => {
    expect(paymentCreateSchema.safeParse(base).success).toBe(true);
    expect(
      paymentCreateSchema.safeParse({
        ...base,
        payment_method: "QRIS",
        reference_number: "REF-001",
      }).success,
    ).toBe(true);
  });

  it("menolak nominal nol, desimal, negatif, dan metode tidak dikenal", () => {
    expect(
      paymentCreateSchema.safeParse({ ...base, amount: "0" }).success,
    ).toBe(false);
    expect(
      paymentCreateSchema.safeParse({ ...base, amount: "5000.5" }).success,
    ).toBe(false);
    expect(
      paymentCreateSchema.safeParse({ ...base, amount: "-1000" }).success,
    ).toBe(false);
    expect(
      paymentCreateSchema.safeParse({ ...base, payment_method: "DEBIT" })
        .success,
    ).toBe(false);
  });
});

describe("paymentRejectSchema dan paymentReverseSchema", () => {
  it("mewajibkan alasan minimal 3 karakter", () => {
    expect(paymentRejectSchema.safeParse({ reason: "ok" }).success).toBe(false);
    expect(
      paymentRejectSchema.safeParse({ reason: "Bukti tidak sesuai" }).success,
    ).toBe(true);
    expect(
      paymentReverseSchema.safeParse({ amount: "1000", reason: "ok" }).success,
    ).toBe(false);
    expect(
      paymentReverseSchema.safeParse({
        amount: "1000",
        reason: "Salah catat nominal",
      }).success,
    ).toBe(true);
  });
});

describe("expenseSaveSchema", () => {
  const base = {
    category_id: categoryId,
    amount: "25000",
    description: "Beli deterjen",
    expense_date: "2026-12-23",
    payment_method: "",
  };

  it("menerima pengeluaran valid tanpa metode pembayaran", () => {
    const parsed = expenseSaveSchema.safeParse(base);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.payment_method).toBeUndefined();
    }
  });

  it("menolak nominal tidak positif, deskripsi pendek, dan tanggal salah", () => {
    expect(
      expenseSaveSchema.safeParse({ ...base, amount: "0" }).success,
    ).toBe(false);
    expect(
      expenseSaveSchema.safeParse({ ...base, amount: "25000.5" }).success,
    ).toBe(false);
    expect(
      expenseSaveSchema.safeParse({ ...base, description: "ab" }).success,
    ).toBe(false);
    expect(
      expenseSaveSchema.safeParse({ ...base, expense_date: "23-12-2026" })
        .success,
    ).toBe(false);
    expect(
      expenseSaveSchema.safeParse({ ...base, category_id: "bukan-uuid" })
        .success,
    ).toBe(false);
  });

  it("mewajibkan alasan pembatalan", () => {
    expect(expenseCancelSchema.safeParse({ reason: "x" }).success).toBe(false);
    expect(
      expenseCancelSchema.safeParse({ reason: "Salah input" }).success,
    ).toBe(true);
  });
});

describe("inventoryTransactionSchema", () => {
  const base = {
    transaction_type: "STOCK_IN" as const,
    quantity: "10",
    unit_cost: "20000",
    reference_type: "",
    reference_id: "",
    notes: "",
  };

  it("menerima transaksi stok dengan jumlah dua desimal", () => {
    expect(inventoryTransactionSchema.safeParse(base).success).toBe(true);
    expect(
      inventoryTransactionSchema.safeParse({ ...base, quantity: "2.5" }).success,
    ).toBe(true);
  });

  it("menolak jumlah lebih dari dua desimal, biaya desimal, dan referensi tidak dikenal", () => {
    expect(
      inventoryTransactionSchema.safeParse({ ...base, quantity: "1.234" })
        .success,
    ).toBe(false);
    expect(
      inventoryTransactionSchema.safeParse({ ...base, unit_cost: "20000.5" })
        .success,
    ).toBe(false);
    expect(
      inventoryTransactionSchema.safeParse({
        ...base,
        reference_type: "expense",
      }).success,
    ).toBe(false);
  });

  it("mengizinkan jumlah negatif untuk penyesuaian (validasi aturan di RPC)", () => {
    expect(
      inventoryTransactionSchema.safeParse({
        ...base,
        transaction_type: "ADJUSTMENT",
        quantity: "-1",
        unit_cost: "",
        notes: "Selisih stok opname",
      }).success,
    ).toBe(true);
  });
});

describe("inventoryItemSaveSchema", () => {
  const base = {
    category_id: "",
    supplier_id: "",
    name: "Deterjen cair",
    sku: "DET-01",
    unit: "liter",
    minimum_stock: "2",
    is_active: true,
  };

  it("menerima item valid tanpa kategori/supplier", () => {
    expect(inventoryItemSaveSchema.safeParse(base).success).toBe(true);
  });

  it("menolak stok minimum negatif atau lebih dari dua desimal", () => {
    expect(
      inventoryItemSaveSchema.safeParse({ ...base, minimum_stock: "-1" })
        .success,
    ).toBe(false);
    expect(
      inventoryItemSaveSchema.safeParse({ ...base, minimum_stock: "1.234" })
        .success,
    ).toBe(false);
    expect(
      inventoryItemSaveSchema.safeParse({ ...base, name: "D" }).success,
    ).toBe(false);
  });
});
