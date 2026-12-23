import { z } from "zod";

import {
  PAYMENT_METHODS,
  VERIFICATION_STATUS_LABELS,
  type VerificationStatus,
} from "@/lib/domain/constants";

import {
  dateOnlySchema,
  emptyToUndefined,
  paginationQuerySchema,
  uuidSchema,
} from "./common";

export const paymentCreateSchema = z.object({
  payment_method: z.enum(PAYMENT_METHODS, "Metode pembayaran tidak valid."),
  amount: z.coerce
    .number()
    .int("Nominal harus bilangan bulat rupiah.")
    .positive("Nominal pembayaran harus lebih dari 0.")
    .max(1_000_000_000_000, "Nominal terlalu besar."),
  reference_number: emptyToUndefined(
    z.string().trim().max(100, "Nomor referensi maksimal 100 karakter."),
  ),
  notes: emptyToUndefined(
    z.string().trim().max(500, "Catatan maksimal 500 karakter."),
  ),
});

export const paymentRejectSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Alasan penolakan minimal 3 karakter.")
    .max(500, "Alasan penolakan maksimal 500 karakter."),
});

export const paymentReverseSchema = z.object({
  amount: z.coerce
    .number()
    .int("Nominal harus bilangan bulat rupiah.")
    .positive("Nominal reversal harus lebih dari 0.")
    .max(1_000_000_000_000, "Nominal terlalu besar."),
  reason: z
    .string()
    .trim()
    .min(3, "Alasan reversal minimal 3 karakter.")
    .max(500, "Alasan reversal maksimal 500 karakter."),
});

const VERIFICATION_STATUSES = Object.keys(
  VERIFICATION_STATUS_LABELS,
) as [VerificationStatus, ...VerificationStatus[]];

export const paymentListQuerySchema = paginationQuerySchema.extend({
  payment_method: emptyToUndefined(z.enum(PAYMENT_METHODS)),
  verification_status: emptyToUndefined(z.enum(VERIFICATION_STATUSES)),
  order_id: emptyToUndefined(uuidSchema),
  customer_id: emptyToUndefined(uuidSchema),
  start_date: emptyToUndefined(dateOnlySchema),
  end_date: emptyToUndefined(dateOnlySchema),
});

export type PaymentCreateInput = z.infer<typeof paymentCreateSchema>;
export type PaymentRejectInput = z.infer<typeof paymentRejectSchema>;
export type PaymentReverseInput = z.infer<typeof paymentReverseSchema>;
export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;
