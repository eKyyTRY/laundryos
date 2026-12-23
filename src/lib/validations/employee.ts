import { z } from "zod";

import { EMPLOYMENT_STATUSES } from "@/lib/domain/constants";

import {
  dateOnlySchema,
  emptyToUndefined,
  paginationQuerySchema,
  uuidSchema,
} from "./common";

const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const employeeCreateSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Email maksimal 254 karakter.")
    .regex(EMAIL_REGEX, "Format email tidak valid."),
  full_name: z
    .string()
    .trim()
    .min(2, "Nama karyawan minimal 2 karakter.")
    .max(120, "Nama karyawan maksimal 120 karakter."),
  phone: emptyToUndefined(
    z.string().trim().max(30, "Nomor telepon maksimal 30 karakter."),
  ),
  role_id: uuidSchema,
});

export const employeeUpdateSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Nama karyawan minimal 2 karakter.")
    .max(120, "Nama karyawan maksimal 120 karakter."),
  phone: emptyToUndefined(
    z.string().trim().max(30, "Nomor telepon maksimal 30 karakter."),
  ),
  role_id: uuidSchema,
  employment_status: z.enum(
    EMPLOYMENT_STATUSES,
    "Status kepegawaian tidak valid.",
  ),
  reason: emptyToUndefined(
    z.string().trim().max(500, "Alasan maksimal 500 karakter."),
  ),
});

export const employeeStatusSchema = z.object({
  is_active: z.boolean(),
  reason: emptyToUndefined(
    z.string().trim().max(500, "Alasan maksimal 500 karakter."),
  ),
});

export const employeeListQuerySchema = paginationQuerySchema.extend({
  role_id: emptyToUndefined(uuidSchema),
  is_active: emptyToUndefined(z.enum(["true", "false"])),
  employment_status: emptyToUndefined(z.enum(EMPLOYMENT_STATUSES)),
});

export const employeeActivityQuerySchema = z.object({
  start_date: emptyToUndefined(dateOnlySchema),
  end_date: emptyToUndefined(dateOnlySchema),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type EmployeeCreateInput = z.infer<typeof employeeCreateSchema>;
export type EmployeeUpdateInput = z.infer<typeof employeeUpdateSchema>;
export type EmployeeStatusInput = z.infer<typeof employeeStatusSchema>;
export type EmployeeListQuery = z.infer<typeof employeeListQuerySchema>;
export type EmployeeActivityQuery = z.infer<typeof employeeActivityQuerySchema>;
