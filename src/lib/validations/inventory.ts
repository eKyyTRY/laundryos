import { z } from "zod";

import { INVENTORY_TRANSACTION_TYPES } from "@/lib/domain/constants";
import { hasTwoDecimalPlaces } from "@/lib/pricing/calculate";

import {
  emptyToUndefined,
  paginationQuerySchema,
  uuidSchema,
} from "./common";

const quantitySchema = z.coerce
  .number()
  .max(1_000_000, "Jumlah terlalu besar.")
  .refine(hasTwoDecimalPlaces, "Jumlah maksimal 2 desimal.");

export const inventoryItemSaveSchema = z.object({
  category_id: emptyToUndefined(uuidSchema),
  supplier_id: emptyToUndefined(uuidSchema),
  name: z
    .string()
    .trim()
    .min(2, "Nama item minimal 2 karakter.")
    .max(120, "Nama item maksimal 120 karakter."),
  sku: emptyToUndefined(z.string().trim().max(60, "SKU maksimal 60 karakter.")),
  unit: z
    .string()
    .trim()
    .min(1, "Satuan wajib diisi.")
    .max(30, "Satuan maksimal 30 karakter."),
  minimum_stock: z.coerce
    .number()
    .min(0, "Stok minimum tidak boleh negatif.")
    .max(1_000_000, "Stok minimum terlalu besar.")
    .refine(hasTwoDecimalPlaces, "Stok minimum maksimal 2 desimal."),
  is_active: z.boolean().default(true),
});

export const inventoryTransactionSchema = z.object({
  transaction_type: z.enum(INVENTORY_TRANSACTION_TYPES),
  quantity: quantitySchema,
  unit_cost: emptyToUndefined(
    z.coerce
      .number()
      .int("Biaya satuan harus bilangan bulat rupiah.")
      .min(0, "Biaya satuan tidak boleh negatif.")
      .max(1_000_000_000_000, "Biaya satuan terlalu besar."),
  ),
  reference_type: emptyToUndefined(z.enum(["order"])),
  reference_id: emptyToUndefined(uuidSchema),
  notes: emptyToUndefined(
    z.string().trim().max(500, "Catatan maksimal 500 karakter."),
  ),
});

export const inventoryCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama kategori minimal 2 karakter.")
    .max(120, "Nama kategori maksimal 120 karakter."),
  description: emptyToUndefined(
    z.string().trim().max(300, "Deskripsi maksimal 300 karakter."),
  ),
});

export const supplierSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama supplier minimal 2 karakter.")
    .max(120, "Nama supplier maksimal 120 karakter."),
  phone: emptyToUndefined(
    z.string().trim().max(30, "Nomor telepon maksimal 30 karakter."),
  ),
  address: emptyToUndefined(
    z.string().trim().max(300, "Alamat maksimal 300 karakter."),
  ),
  notes: emptyToUndefined(
    z.string().trim().max(500, "Catatan maksimal 500 karakter."),
  ),
});

export const inventoryListQuerySchema = paginationQuerySchema.extend({
  category_id: emptyToUndefined(uuidSchema),
  is_active: emptyToUndefined(z.enum(["true", "false"])),
});

export type InventoryItemSaveInput = z.infer<typeof inventoryItemSaveSchema>;
export type InventoryTransactionInput = z.infer<
  typeof inventoryTransactionSchema
>;
export type InventoryCategoryInput = z.infer<typeof inventoryCategorySchema>;
export type SupplierInput = z.infer<typeof supplierSchema>;
export type InventoryListQuery = z.infer<typeof inventoryListQuerySchema>;
