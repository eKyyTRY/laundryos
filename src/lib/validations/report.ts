import { z } from "zod";

import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/lib/domain/constants";

import {
  dateOnlySchema,
  emptyToUndefined,
  paginationQuerySchema,
  uuidSchema,
} from "./common";

export const REPORT_TYPES = [
  "revenue",
  "orders",
  "payments",
  "expenses",
  "inventory",
  "services",
  "customers",
  "employees",
  "delayed",
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const reportTypeSchema = z.enum(REPORT_TYPES);

export const reportQuerySchema = z.object({
  start_date: emptyToUndefined(dateOnlySchema),
  end_date: emptyToUndefined(dateOnlySchema),
  status: emptyToUndefined(z.enum(ORDER_STATUSES)),
  payment_status: emptyToUndefined(z.enum(PAYMENT_STATUSES)),
  service_id: emptyToUndefined(uuidSchema),
  employee_id: emptyToUndefined(uuidSchema),
});

export const reportExportQuerySchema = reportQuerySchema.extend({
  format: z.enum(["pdf", "xlsx"], "Format ekspor harus pdf atau xlsx."),
});

export const auditListQuerySchema = paginationQuerySchema.extend({
  entity_type: emptyToUndefined(
    z.string().trim().max(60, "Jenis entitas terlalu panjang."),
  ),
  action: emptyToUndefined(
    z.string().trim().max(80, "Nama aksi terlalu panjang."),
  ),
  user_id: emptyToUndefined(uuidSchema),
  start_date: emptyToUndefined(dateOnlySchema),
  end_date: emptyToUndefined(dateOnlySchema),
});

export type ReportQuery = z.infer<typeof reportQuerySchema>;
export type ReportExportQuery = z.infer<typeof reportExportQuerySchema>;
export type AuditListQuery = z.infer<typeof auditListQuerySchema>;
