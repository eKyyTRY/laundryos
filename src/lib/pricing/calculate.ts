import type { PricingType } from "@/lib/domain/constants";

const MAX_SAFE_PRICE = Number.MAX_SAFE_INTEGER;

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} harus bilangan bulat tidak negatif.`);
  }
}

export function calculateItemSubtotal(input: {
  pricingType: PricingType;
  unitPrice: number;
  quantity: number;
}): number {
  const { pricingType, unitPrice, quantity } = input;

  assertNonNegativeInteger(unitPrice, "Harga satuan");
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new RangeError("Jumlah item harus lebih dari 0.");
  }

  if (pricingType === "PER_KG") {
    // Berat disimpan 2 desimal. Hitung dengan integer (sen) agar pembulatan
    // ROUND_HALF_UP konsisten dengan PostgreSQL round(numeric).
    const hundredths = Math.round(quantity * 100);
    if (hundredths > MAX_SAFE_PRICE / Math.max(unitPrice, 1)) {
      throw new RangeError("Nilai berat atau harga terlalu besar.");
    }
    return Math.floor((hundredths * unitPrice + 50) / 100);
  }

  if (!Number.isInteger(quantity)) {
    throw new RangeError("Jumlah item harus bilangan bulat.");
  }

  const subtotal = quantity * unitPrice;
  if (!Number.isSafeInteger(subtotal)) {
    throw new RangeError("Subtotal item terlalu besar.");
  }
  return subtotal;
}

export function calculateOrderTotals(input: {
  subtotal: number;
  discount: number;
  additionalCharges: number;
}): { totalAmount: number } {
  const { subtotal, discount, additionalCharges } = input;

  assertNonNegativeInteger(subtotal, "Subtotal");
  assertNonNegativeInteger(discount, "Diskon");
  assertNonNegativeInteger(additionalCharges, "Biaya tambahan");

  const totalAmount = subtotal + additionalCharges - discount;
  if (totalAmount < 0) {
    throw new RangeError(
      "Diskon tidak boleh melebihi subtotal dan biaya tambahan.",
    );
  }

  return { totalAmount };
}

export function hasTwoDecimalPlaces(value: number): boolean {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}
