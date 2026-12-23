import { z } from "zod";

import { emptyToUndefined } from "./common";

const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const NUMBER_FORMAT_REGEX =
  /^[A-Za-z0-9._-]+(\{YYYYMMDD\})?[A-Za-z0-9._-]*\{SEQ:[1-9]\}[A-Za-z0-9._-]*$/;

export const receiptFormatSchema = z
  .object({
    paper: z.enum(["58mm", "80mm"], "Ukuran kertas nota harus 58mm atau 80mm."),
    show_logo: z.boolean("Opsi logo nota harus boolean."),
    show_qr: z.boolean("Opsi QR nota harus boolean."),
    footer: z
      .string()
      .trim()
      .max(200, "Footer nota maksimal 200 karakter."),
  })
  .strict();

export const settingsMapSchema = z
  .object({
    "business.name": z
      .string()
      .trim()
      .min(1, "Nama bisnis wajib diisi.")
      .max(120, "Nama bisnis maksimal 120 karakter.")
      .optional(),
    "business.address": z
      .string()
      .trim()
      .max(500, "Alamat maksimal 500 karakter.")
      .optional(),
    "business.phone": z
      .string()
      .trim()
      .max(30, "Telepon maksimal 30 karakter.")
      .optional(),
    "business.email": z
      .string()
      .trim()
      .toLowerCase()
      .max(254, "Email maksimal 254 karakter.")
      .refine(
        (value) => value === "" || EMAIL_REGEX.test(value),
        "Format email bisnis tidak valid.",
      )
      .optional(),
    "order.number_format": z
      .string()
      .trim()
      .max(40, "Format nomor pesanan maksimal 40 karakter.")
      .regex(
        NUMBER_FORMAT_REGEX,
        "Format nomor pesanan harus memuat {SEQ:n} dan token yang didukung.",
      )
      .optional(),
    "order.default_due_hours": z
      .number("Due date default harus berupa angka.")
      .int("Due date default harus bilangan bulat.")
      .min(1, "Due date default minimal 1 jam.")
      .max(720, "Due date default maksimal 720 jam.")
      .optional(),
    "notifications.due_soon_hours": z
      .number("Batas pengingat harus berupa angka.")
      .int("Batas pengingat harus bilangan bulat.")
      .min(1, "Batas pengingat minimal 1 jam.")
      .max(168, "Batas pengingat maksimal 168 jam.")
      .optional(),
    "receipt.format": receiptFormatSchema.optional(),
    "qc.default_template_id": z
      .string()
      .uuid("Template QC tidak valid.")
      .nullable()
      .optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Minimal satu pengaturan harus diisi.",
  });

export const settingsUpdateSchema = z.object({
  settings: settingsMapSchema,
  reason: emptyToUndefined(
    z.string().trim().max(500, "Alasan maksimal 500 karakter."),
  ),
});

export type ReceiptFormat = z.infer<typeof receiptFormatSchema>;
export type SettingsMap = z.infer<typeof settingsMapSchema>;
export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;
