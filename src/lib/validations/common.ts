import { z } from "zod";

export const uuidSchema = z.string().uuid("ID tidak valid.");

export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.");

export function emptyToUndefined<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess(
    (value) => (value === "" || value === null ? undefined : value),
    schema.optional(),
  );
}

export function numberWithDefault<T extends z.ZodTypeAny>(
  schema: T,
  fallback: number,
) {
  return z.preprocess(
    (value) =>
      value === "" || value === null || value === undefined ? fallback : value,
    schema,
  );
}

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: emptyToUndefined(z.string().trim().max(100, "Kata kunci terlalu panjang.")),
});

export const idParamSchema = z.object({
  id: uuidSchema,
});
