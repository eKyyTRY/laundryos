import { z } from "zod";

import {
  EXPENSE_STATUSES,
  PAYMENT_METHODS,
} from "@/lib/domain/constants";

import {
  dateOnlySchema,
  emptyToUndefined,
  paginationQuerySchema,
  uuidSchema,
} from "./common";

export const expenseSaveSchema = z.object({
  category_id: uuidSchema,
  amount: z.coerce
    .number()
    .int("Nominal harus bilangan bulat rupiah.")
    .positive("Nominal pengeluaran harus lebih dari 0.")
    .max(1_000_000_000_000, "Nominal terlalu besar."),
  description: z
    .string()
    .trim()
    .min(3, "Deskripsi minimal 3 karakter.")
    .max(500, "Deskripsi maksimal 500 karakter."),
  expense_date: dateOnlySchema,
  payment_method: emptyToUndefined(z.enum(PAYMENT_METHODS)),
});

export const expenseCancelSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Alasan pembatalan minimal 3 karakter.")
    .max(500, "Alasan pembatalan maksimal 500 karakter."),
});

export const expenseListQuerySchema = paginationQuerySchema.extend({
  category_id: emptyToUndefined(uuidSchema),
  status: emptyToUndefined(z.enum(EXPENSE_STATUSES)),
  start_date: emptyToUndefined(dateOnlySchema),
  end_date: emptyToUndefined(dateOnlySchema),
});

export type ExpenseSaveInput = z.infer<typeof expenseSaveSchema>;
export type ExpenseCancelInput = z.infer<typeof expenseCancelSchema>;
export type ExpenseListQuery = z.infer<typeof expenseListQuerySchema>;
