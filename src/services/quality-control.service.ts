import "server-only";

import { randomUUID } from "node:crypto";

import { requirePermission } from "@/lib/auth/authorize";
import type { AuthContext } from "@/lib/auth/context";
import { AppError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { mapSupabaseError } from "@/lib/rpc";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";
import { idParamSchema } from "@/lib/validations/common";
import {
  qcPhotoUploadMetaSchema,
  qcSubmitSchema,
  qcTemplateSchema,
} from "@/lib/validations/quality-control";
import type { Database, Json } from "@/types/database.types";

type TemplateRow = Database["public"]["Tables"]["qc_templates"]["Row"];
type TemplateItemRow =
  Database["public"]["Tables"]["qc_template_items"]["Row"];
type CheckRow = Database["public"]["Tables"]["quality_checks"]["Row"];
type CheckItemRow =
  Database["public"]["Tables"]["quality_check_items"]["Row"];

export type QcTemplateItemDTO = {
  id: string;
  label: string;
  is_required: boolean;
  sort_order: number;
};

export type QcTemplateDTO = {
  id: string;
  name: string;
  service_id: string | null;
  is_active: boolean;
  created_at: string;
  items: QcTemplateItemDTO[];
};

export type QualityCheckItemDTO = {
  id: string;
  label_snapshot: string;
  is_passed: boolean | null;
  notes: string | null;
  is_required_snapshot: boolean;
};

export type QualityCheckDTO = {
  id: string;
  order_id: string;
  inspector_id: string;
  inspector_name: string | null;
  status: "DRAFT" | "PASSED" | "FAILED";
  notes: string | null;
  inspected_at: string | null;
  damage_report: string | null;
  stain_report: string | null;
  photo_paths: string[];
  items: QualityCheckItemDTO[];
};

const QC_BUCKET = "qc-photos";
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function jsonRecord(value: Json | null): Record<string, Json | undefined> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>;
  }
  throw new AppError("INTERNAL_ERROR", 500, "Respons server tidak valid.");
}

function mapTemplateItem(row: TemplateItemRow): QcTemplateItemDTO {
  return {
    id: row.id,
    label: row.label,
    is_required: row.is_required,
    sort_order: row.sort_order,
  };
}

function mapTemplate(
  row: TemplateRow,
  items: TemplateItemRow[],
): QcTemplateDTO {
  return {
    id: row.id,
    name: row.name,
    service_id: row.service_id,
    is_active: row.is_active,
    created_at: row.created_at,
    items: items
      .filter((item) => item.template_id === row.id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(mapTemplateItem),
  };
}

export async function listQcTemplates(
  context: AuthContext,
): Promise<QcTemplateDTO[]> {
  requirePermission(context, "qc.view");
  const supabase = await createServerSupabaseClient();
  const [templatesResult, itemsResult] = await Promise.all([
    supabase.from("qc_templates").select("*").order("name", { ascending: true }),
    supabase
      .from("qc_template_items")
      .select("*")
      .order("sort_order", { ascending: true }),
  ]);
  if (templatesResult.error) throw mapSupabaseError(templatesResult.error);
  if (itemsResult.error) throw mapSupabaseError(itemsResult.error);

  const items = itemsResult.data ?? [];
  return (templatesResult.data ?? []).map((row) => mapTemplate(row, items));
}

export async function getQcTemplate(
  id: string,
  context: AuthContext,
): Promise<QcTemplateDTO> {
  requirePermission(context, "qc.view");
  const { id: templateId } = parseInput(idParamSchema, { id });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("qc_templates")
    .select("*")
    .eq("id", templateId)
    .maybeSingle();
  if (error) throw mapSupabaseError(error);
  if (!data) {
    throw new AppError("NOT_FOUND", 404, "Template QC tidak ditemukan.");
  }
  const { data: items, error: itemsError } = await supabase
    .from("qc_template_items")
    .select("*")
    .eq("template_id", templateId)
    .order("sort_order", { ascending: true });
  if (itemsError) throw mapSupabaseError(itemsError);
  return mapTemplate(data, items ?? []);
}

export async function saveQcTemplate(
  rawInput: unknown,
  context: AuthContext,
): Promise<QcTemplateDTO> {
  requirePermission(context, "settings.manage");
  const input = parseInput(qcTemplateSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("save_qc_template", {
    p_template_id: input.template_id ?? null,
    p_name: input.name,
    p_service_id: input.service_id ?? null,
    p_is_active: input.is_active,
    p_items: input.items.map((item) => ({
      label: item.label,
      is_required: item.is_required,
    })) as unknown as Json,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return getQcTemplate(String(record.id), context);
}

async function fetchCheck(
  row: CheckRow,
  context: AuthContext,
): Promise<QualityCheckDTO> {
  const supabase = await createServerSupabaseClient();
  const [itemsResult, inspectorResult] = await Promise.all([
    supabase
      .from("quality_check_items")
      .select("*")
      .eq("quality_check_id", row.id)
      .order("id", { ascending: true }),
    supabase
      .from("profiles")
      .select("full_name")
      .eq("id", row.inspector_id)
      .maybeSingle(),
  ]);
  if (itemsResult.error) throw mapSupabaseError(itemsResult.error);
  void context;
  return {
    id: row.id,
    order_id: row.order_id,
    inspector_id: row.inspector_id,
    inspector_name: inspectorResult.data?.full_name ?? null,
    status: row.status as QualityCheckDTO["status"],
    notes: row.notes,
    inspected_at: row.inspected_at,
    damage_report: row.damage_report,
    stain_report: row.stain_report,
    photo_paths: row.photo_paths ?? [],
    items: ((itemsResult.data ?? []) as CheckItemRow[]).map((item) => ({
      id: item.id,
      label_snapshot: item.label_snapshot,
      is_passed: item.is_passed,
      notes: item.notes,
      is_required_snapshot: item.is_required_snapshot,
    })),
  };
}

export async function getQualityCheckById(
  checkId: string,
  context: AuthContext,
): Promise<QualityCheckDTO> {
  requirePermission(context, "qc.view");
  const { id } = parseInput(idParamSchema, { id: checkId });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("quality_checks")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw mapSupabaseError(error);
  if (!data) {
    throw new AppError("NOT_FOUND", 404, "Pemeriksaan QC tidak ditemukan.");
  }
  return fetchCheck(data, context);
}

export async function getQualityCheckByOrder(
  orderId: string,
  context: AuthContext,
): Promise<QualityCheckDTO | null> {
  requirePermission(context, "qc.view");
  const { id } = parseInput(idParamSchema, { id: orderId });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("quality_checks")
    .select("*")
    .eq("order_id", id)
    .maybeSingle();
  if (error) throw mapSupabaseError(error);
  if (!data) return null;
  return fetchCheck(data, context);
}

export async function getQualityCheckStatusMap(
  orderIds: string[],
  context: AuthContext,
): Promise<Map<string, "DRAFT" | "PASSED" | "FAILED">> {
  requirePermission(context, "qc.view");
  const map = new Map<string, "DRAFT" | "PASSED" | "FAILED">();
  const uniqueIds = [...new Set(orderIds)];
  if (uniqueIds.length === 0) return map;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("quality_checks")
    .select("order_id, status")
    .in("order_id", uniqueIds);
  if (error) throw mapSupabaseError(error);
  for (const row of data ?? []) {
    map.set(row.order_id, row.status as "DRAFT" | "PASSED" | "FAILED");
  }
  return map;
}

export async function startQualityCheck(
  orderId: string,
  context: AuthContext,
): Promise<QualityCheckDTO> {
  requirePermission(context, "qc.perform");
  const { id } = parseInput(idParamSchema, { id: orderId });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("start_quality_check", {
    p_order_id: id,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return getQualityCheckById(String(record.id), context);
}

export async function submitQualityCheck(
  checkId: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<QualityCheckDTO> {
  requirePermission(context, "qc.perform");
  const { id } = parseInput(idParamSchema, { id: checkId });
  const input = parseInput(qcSubmitSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("submit_quality_check", {
    p_check_id: id,
    p_items: input.items.map((item) => ({
      id: item.id,
      is_passed: item.is_passed,
      notes: item.notes ?? null,
    })) as unknown as Json,
    p_notes: input.notes ?? null,
    p_damage_report: input.damage_report ?? null,
    p_stain_report: input.stain_report ?? null,
    p_photo_paths: input.photo_paths,
  });
  if (error) throw mapSupabaseError(error);
  return getQualityCheckById(id, context);
}

export async function uploadQcPhoto(
  checkId: string,
  file: File,
  context: AuthContext,
): Promise<{ path: string }> {
  requirePermission(context, "qc.perform");
  enforceRateLimit(`qc-photo-upload:${context.userId}`, {
    limit: 30,
    windowMs: 60_000,
  });
  const { id } = parseInput(idParamSchema, { id: checkId });
  const check = await getQualityCheckById(id, context);
  if (check.status === "PASSED") {
    throw new AppError(
      "CONFLICT",
      409,
      "Quality control yang sudah lulus tidak dapat diubah.",
    );
  }

  const extension = PHOTO_MIME_EXTENSIONS[file.type];
  if (!extension) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Format foto harus JPG, PNG, atau WEBP.",
    );
  }
  if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Ukuran foto maksimal 5 MB.",
    );
  }

  const path = `checks/${id}/${randomUUID()}.${extension}`;
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.storage
    .from(QC_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });

  if (error) {
    throw new AppError(
      "INTERNAL_ERROR",
      500,
      "Foto QC gagal diunggah. Pastikan penyimpanan QC sudah dikonfigurasi.",
    );
  }

  return { path };
}

export async function getQcPhotoSignedUrl(
  rawPath: string,
  context: AuthContext,
): Promise<{ url: string }> {
  requirePermission(context, "qc.view");
  const { path } = parseInput(qcPhotoUploadMetaSchema, { path: rawPath });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.storage
    .from(QC_BUCKET)
    .createSignedUrl(path, 300);
  if (error || !data?.signedUrl) {
    throw new AppError("NOT_FOUND", 404, "Foto tidak ditemukan.");
  }
  return { url: data.signedUrl };
}
