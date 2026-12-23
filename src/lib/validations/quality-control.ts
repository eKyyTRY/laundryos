import { z } from "zod";

import { emptyToUndefined, uuidSchema } from "./common";

export const qcItemResultSchema = z.object({
  id: uuidSchema,
  is_passed: z.boolean().nullable(),
  notes: emptyToUndefined(
    z.string().trim().max(500, "Catatan item maksimal 500 karakter."),
  ),
});

export const qcSubmitSchema = z.object({
  items: z.array(qcItemResultSchema).min(1, "Item QC wajib diisi."),
  notes: emptyToUndefined(
    z.string().trim().max(1000, "Catatan QC maksimal 1000 karakter."),
  ),
  damage_report: emptyToUndefined(
    z.string().trim().max(1000, "Laporan kerusakan maksimal 1000 karakter."),
  ),
  stain_report: emptyToUndefined(
    z.string().trim().max(1000, "Laporan noda maksimal 1000 karakter."),
  ),
  photo_paths: z
    .array(z.string().trim().min(1).max(300))
    .max(10, "Maksimal 10 foto per pemeriksaan.")
    .default([]),
});

export const qcTemplateItemSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Label item wajib diisi.")
    .max(200, "Label item maksimal 200 karakter."),
  is_required: z.boolean().default(true),
});

export const qcTemplateSchema = z.object({
  template_id: emptyToUndefined(uuidSchema),
  name: z
    .string()
    .trim()
    .min(2, "Nama template minimal 2 karakter.")
    .max(120, "Nama template maksimal 120 karakter."),
  service_id: emptyToUndefined(uuidSchema),
  is_active: z.boolean().default(true),
  items: z
    .array(qcTemplateItemSchema)
    .min(1, "Template minimal memiliki satu item.")
    .max(50, "Maksimal 50 item per template."),
});

export const qcTemplateFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama template minimal 2 karakter.")
    .max(120, "Nama template maksimal 120 karakter."),
  service_id: z.string(),
  is_active: z.boolean(),
  items: z
    .array(
      z.object({
        label: z
          .string()
          .trim()
          .min(1, "Label item wajib diisi.")
          .max(200, "Label item maksimal 200 karakter."),
        is_required: z.boolean(),
      }),
    )
    .min(1, "Template minimal memiliki satu item.")
    .max(50, "Maksimal 50 item per template."),
});

export const qcPhotoUploadMetaSchema = z.object({
  path: z
    .string()
    .trim()
    .regex(
      /^checks\/[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/,
      "Lokasi foto tidak valid.",
    ),
});

export type QcSubmitInput = z.infer<typeof qcSubmitSchema>;
export type QcTemplateInput = z.infer<typeof qcTemplateSchema>;
export type QcTemplateFormInput = z.infer<typeof qcTemplateFormSchema>;
