import { z } from "zod";

import { ORDER_STATUSES, WORKFLOW_STATUSES } from "@/lib/domain/constants";

import { emptyToUndefined, paginationQuerySchema } from "./common";

export const transitionOrderSchema = z.object({
  new_status: z.enum(WORKFLOW_STATUSES, {
    message: "Status tujuan tidak valid.",
  }),
  notes: emptyToUndefined(
    z.string().trim().max(500, "Catatan maksimal 500 karakter."),
  ),
});

export const correctOrderStatusSchema = z.object({
  new_status: z.enum(WORKFLOW_STATUSES, {
    message: "Status tujuan tidak valid.",
  }),
  reason: z
    .string()
    .trim()
    .min(3, "Alasan koreksi minimal 3 karakter.")
    .max(500, "Alasan koreksi maksimal 500 karakter."),
});

export const operationsQueueQuerySchema = paginationQuerySchema.extend({
  scope: emptyToUndefined(
    z.enum(["active", "overdue", "due_soon", "all"]),
  ).transform((value) => value ?? "active"),
  status: emptyToUndefined(z.enum(ORDER_STATUSES)),
});

export type TransitionOrderInput = z.infer<typeof transitionOrderSchema>;
export type CorrectOrderStatusInput = z.infer<typeof correctOrderStatusSchema>;
export type OperationsQueueQuery = z.infer<typeof operationsQueueQuerySchema>;
