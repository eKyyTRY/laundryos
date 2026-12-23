import { z } from "zod";

import { PRICING_TYPES } from "@/lib/domain/constants";
import { hasTwoDecimalPlaces } from "@/lib/pricing/calculate";

import { emptyToUndefined, paginationQuerySchema } from "./common";

export const pricingTypeSchema = z.enum(PRICING_TYPES, {
  message: "Tipe harga layanan tidak valid.",
});

export const serviceInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama layanan minimal 2 karakter.")
    .max(120, "Nama layanan maksimal 120 karakter."),
  description: emptyToUndefined(
    z.string().trim().max(1000, "Deskripsi maksimal 1000 karakter."),
  ),
  category: emptyToUndefined(
    z.string().trim().max(60, "Kategori maksimal 60 karakter."),
  ),
  pricing_type: pricingTypeSchema,
  current_price: z.coerce
    .number()
    .int("Harga harus bilangan bulat rupiah.")
    .min(0, "Harga tidak boleh negatif.")
    .max(1_000_000_000_000, "Harga terlalu besar."),
  minimum_quantity: z.coerce
    .number()
    .min(0, "Minimum quantity tidak boleh negatif.")
    .max(1_000_000, "Minimum quantity terlalu besar.")
    .refine(hasTwoDecimalPlaces, "Minimum quantity maksimal 2 desimal."),
  estimated_duration_hours: z.coerce
    .number()
    .int("Estimasi durasi harus bilangan bulat jam.")
    .min(0, "Estimasi durasi tidak boleh negatif.")
    .max(720, "Estimasi durasi maksimal 720 jam."),
  reason: emptyToUndefined(
    z.string().trim().max(500, "Alasan perubahan maksimal 500 karakter."),
  ),
});

export const serviceFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama layanan minimal 2 karakter.")
    .max(120, "Nama layanan maksimal 120 karakter."),
  description: z.string().trim().max(1000, "Deskripsi maksimal 1000 karakter."),
  category: z.string().trim().max(60, "Kategori maksimal 60 karakter."),
  pricing_type: pricingTypeSchema,
  current_price: z
    .string()
    .trim()
    .min(1, "Harga wajib diisi.")
    .regex(/^\d+$/, "Harga harus bilangan bulat rupiah tanpa titik atau simbol."),
  minimum_quantity: z
    .string()
    .trim()
    .min(1, "Minimum quantity wajib diisi.")
    .regex(/^\d+(\.\d{1,2})?$/, "Minimum quantity maksimal 2 desimal."),
  estimated_duration_hours: z
    .string()
    .trim()
    .min(1, "Estimasi durasi wajib diisi.")
    .regex(/^\d+$/, "Estimasi durasi harus bilangan bulat jam."),
  reason: z.string().trim().max(500, "Alasan perubahan maksimal 500 karakter."),
});

export const serviceStatusSchema = z.object({
  is_active: z.boolean(),
});

export const serviceListQuerySchema = paginationQuerySchema.extend({
  is_active: emptyToUndefined(z.enum(["true", "false"])),
  category: emptyToUndefined(
    z.string().trim().max(60, "Kategori terlalu panjang."),
  ),
  pricing_type: emptyToUndefined(pricingTypeSchema),
  sort: emptyToUndefined(
    z.enum([
      "name:asc",
      "name:desc",
      "current_price:asc",
      "current_price:desc",
      "created_at:desc",
    ]),
  ).transform((value) => value ?? "name:asc"),
});

export type ServiceInput = z.infer<typeof serviceInputSchema>;
export type ServiceFormInput = z.infer<typeof serviceFormSchema>;
export type ServiceListQuery = z.infer<typeof serviceListQuerySchema>;
