import { z } from "zod";

import { emptyToUndefined, paginationQuerySchema } from "./common";

export const customerInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama pelanggan minimal 2 karakter.")
    .max(120, "Nama pelanggan maksimal 120 karakter."),
  phone: emptyToUndefined(
    z.string().trim().max(30, "Nomor telepon maksimal 30 karakter."),
  ),
  address: emptyToUndefined(
    z.string().trim().max(500, "Alamat maksimal 500 karakter."),
  ),
  notes: emptyToUndefined(
    z.string().trim().max(1000, "Catatan maksimal 1000 karakter."),
  ),
});

export const customerFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama pelanggan minimal 2 karakter.")
    .max(120, "Nama pelanggan maksimal 120 karakter."),
  phone: z.string().trim().max(30, "Nomor telepon maksimal 30 karakter."),
  address: z.string().trim().max(500, "Alamat maksimal 500 karakter."),
  notes: z.string().trim().max(1000, "Catatan maksimal 1000 karakter."),
});

export const customerStatusSchema = z.object({
  is_active: z.boolean(),
});

export const customerListQuerySchema = paginationQuerySchema.extend({
  is_active: emptyToUndefined(z.enum(["true", "false"])),
  sort: emptyToUndefined(
    z.enum([
      "name:asc",
      "name:desc",
      "created_at:asc",
      "created_at:desc",
    ]),
  ).transform((value) => value ?? "created_at:desc"),
});

export type CustomerInput = z.infer<typeof customerInputSchema>;
export type CustomerFormInput = z.infer<typeof customerFormSchema>;
export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;
