import { z } from "zod";

import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
} from "@/lib/domain/constants";
import { hasTwoDecimalPlaces } from "@/lib/pricing/calculate";
import { parseJakartaDateTime } from "@/lib/utils/date";

import {
  dateOnlySchema,
  emptyToUndefined,
  numberWithDefault,
  paginationQuerySchema,
  uuidSchema,
} from "./common";

const dateTimeStringSchema = z
  .string()
  .trim()
  .refine(
    (value) => parseJakartaDateTime(value) !== null,
    "Format tanggal dan waktu tidak valid.",
  );

const optionalWeightSchema = emptyToUndefined(
  z.coerce
    .number()
    .min(0, "Berat tidak boleh negatif.")
    .max(1_000_000, "Berat terlalu besar.")
    .refine(hasTwoDecimalPlaces, "Berat maksimal 2 desimal."),
);

const nonNegativeIntWithDefault = numberWithDefault(
  z.coerce
    .number()
    .int("Nilai harus bilangan bulat rupiah.")
    .min(0, "Nilai tidak boleh negatif.")
    .max(1_000_000_000_000, "Nilai terlalu besar."),
  0,
);

export const orderItemInputSchema = z.object({
  service_id: uuidSchema,
  quantity: z.coerce
    .number()
    .positive("Jumlah item harus lebih dari 0.")
    .max(1_000_000, "Jumlah item terlalu besar.")
    .refine(hasTwoDecimalPlaces, "Jumlah item maksimal 2 desimal."),
  notes: emptyToUndefined(
    z.string().trim().max(500, "Catatan item maksimal 500 karakter."),
  ),
});

export const orderCreateSchema = z.object({
  customer_id: uuidSchema,
  order_date: emptyToUndefined(dateTimeStringSchema),
  due_date: emptyToUndefined(dateTimeStringSchema),
  estimated_weight: optionalWeightSchema,
  actual_weight: optionalWeightSchema,
  discount: nonNegativeIntWithDefault,
  additional_charges: nonNegativeIntWithDefault,
  notes: emptyToUndefined(
    z.string().trim().max(1000, "Catatan maksimal 1000 karakter."),
  ),
  internal_notes: emptyToUndefined(
    z.string().trim().max(1000, "Catatan internal maksimal 1000 karakter."),
  ),
  items: z
    .array(orderItemInputSchema)
    .min(1, "Pesanan minimal memiliki satu item.")
    .max(50, "Maksimal 50 item per pesanan."),
});

export const orderUpdateSchema = orderCreateSchema.extend({
  reason: emptyToUndefined(
    z.string().trim().max(500, "Alasan koreksi maksimal 500 karakter."),
  ),
});

export const cancelOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Alasan pembatalan minimal 3 karakter.")
    .max(500, "Alasan pembatalan maksimal 500 karakter."),
});

export const recalculateOrderSchema = z.object({
  reason: emptyToUndefined(
    z.string().trim().max(500, "Alasan maksimal 500 karakter."),
  ),
});

const dateTimeLocalStringSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || parseJakartaDateTime(value) !== null,
    "Format tanggal dan waktu tidak valid.",
  );

const decimalFormStringSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || /^\d+(\.\d{1,2})?$/.test(value),
    "Masukkan angka dengan maksimal 2 desimal.",
  );

const rupiahFormStringSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || /^\d+$/.test(value),
    "Masukkan bilangan bulat rupiah tanpa titik atau simbol.",
  );

export const orderItemFormSchema = z.object({
  service_id: z.string().min(1, "Pilih layanan."),
  quantity: z
    .string()
    .trim()
    .refine(
      (value) => /^\d+(\.\d{1,2})?$/.test(value) && Number(value) > 0,
      "Jumlah harus lebih dari 0 dengan maksimal 2 desimal.",
    ),
  notes: z.string().trim().max(500, "Catatan item maksimal 500 karakter."),
});

export const orderFormSchema = z.object({
  customer_id: z.string().min(1, "Pilih pelanggan."),
  order_date: dateTimeLocalStringSchema,
  due_date: dateTimeLocalStringSchema,
  estimated_weight: decimalFormStringSchema,
  actual_weight: decimalFormStringSchema,
  discount: rupiahFormStringSchema,
  additional_charges: rupiahFormStringSchema,
  notes: z.string().trim().max(1000, "Catatan maksimal 1000 karakter."),
  internal_notes: z
    .string()
    .trim()
    .max(1000, "Catatan internal maksimal 1000 karakter."),
  reason: z.string().trim().max(500, "Alasan koreksi maksimal 500 karakter."),
  items: z
    .array(orderItemFormSchema)
    .min(1, "Pesanan minimal memiliki satu item.")
    .max(50, "Maksimal 50 item per pesanan."),
});

export const orderListQuerySchema = paginationQuerySchema.extend({
  status: emptyToUndefined(z.enum(ORDER_STATUSES)),
  payment_status: emptyToUndefined(z.enum(PAYMENT_STATUSES)),
  customer_id: emptyToUndefined(uuidSchema),
  start_date: emptyToUndefined(dateOnlySchema),
  end_date: emptyToUndefined(dateOnlySchema),
  sort: emptyToUndefined(
    z.enum([
      "order_date:desc",
      "order_date:asc",
      "due_date:asc",
      "due_date:desc",
      "total_amount:desc",
      "total_amount:asc",
    ]),
  ).transform((value) => value ?? "order_date:desc"),
});

export type OrderItemInput = z.infer<typeof orderItemInputSchema>;
export type OrderCreateInput = z.infer<typeof orderCreateSchema>;
export type OrderUpdateInput = z.infer<typeof orderUpdateSchema>;
export type OrderFormInput = z.infer<typeof orderFormSchema>;
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;
