import "server-only";

import { randomUUID } from "node:crypto";

import { cache } from "react";

import { requirePermission } from "@/lib/auth/authorize";
import type { AuthContext } from "@/lib/auth/context";
import { AppError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { mapSupabaseError } from "@/lib/rpc";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { validateLogoUpload } from "@/lib/uploads/logo";
import { parseInput } from "@/lib/validation";
import {
  settingsUpdateSchema,
  type SettingsUpdateInput,
} from "@/lib/validations/settings";
import type { Json } from "@/types/database.types";

const LOGO_BUCKET = "business-assets";

export type BusinessProfile = {
  name: string;
  address: string;
  phone: string;
  email: string;
  logoPath: string | null;
  receiptFooter: string;
  showLogo: boolean;
  showQr: boolean;
  paper: string;
};

export type SettingsDTO = {
  business: {
    name: string;
    address: string;
    phone: string;
    email: string;
    logoPath: string | null;
  };
  locale: {
    timezone: string;
    currency: string;
  };
  order: {
    numberFormat: string;
    defaultDueHours: number;
  };
  receipt: {
    paper: "58mm" | "80mm";
    showLogo: boolean;
    showQr: boolean;
    footer: string;
  };
  qc: {
    defaultTemplateId: string | null;
  };
  notifications: {
    dueSoonHours: number;
  };
  inventory: {
    allowNegativeStock: boolean;
  };
  pricing: {
    rounding: string;
  };
  aiAssistantEnabled: boolean;
};

export type SettingsUpdateResult = {
  settings: SettingsDTO;
  updated: Record<string, unknown>;
};

export type LogoUploadResult = {
  logo_path: string | null;
  url: string | null;
};

function asString(value: Json | undefined, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asBoolean(value: Json | undefined, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asNumber(value: Json | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asRecord(value: Json | undefined): Record<string, Json | undefined> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>;
  }
  return {};
}

function buildSettings(
  settings: Map<string, Json | undefined>,
): SettingsDTO {
  const receipt = asRecord(settings.get("receipt.format"));
  const paper = asString(receipt.paper, "80mm") === "58mm" ? "58mm" : "80mm";
  const defaultTemplateId = asString(
    settings.get("qc.default_template_id"),
    "",
  );

  return {
    business: {
      name: asString(settings.get("business.name"), "LaundryOS"),
      address: asString(settings.get("business.address")),
      phone: asString(settings.get("business.phone")),
      email: asString(settings.get("business.email")),
      logoPath: asString(settings.get("business.logo_path")) || null,
    },
    locale: {
      timezone: asString(settings.get("locale.timezone"), "Asia/Jakarta"),
      currency: asString(settings.get("locale.currency"), "IDR"),
    },
    order: {
      numberFormat: asString(
        settings.get("order.number_format"),
        "LDR-{YYYYMMDD}-{SEQ:4}",
      ),
      defaultDueHours: asNumber(settings.get("order.default_due_hours"), 48),
    },
    receipt: {
      paper,
      showLogo: asBoolean(receipt.show_logo, true),
      showQr: asBoolean(receipt.show_qr, true),
      footer: asString(receipt.footer, "Terima kasih"),
    },
    qc: {
      defaultTemplateId: defaultTemplateId || null,
    },
    notifications: {
      dueSoonHours: asNumber(
        settings.get("notifications.due_soon_hours"),
        24,
      ),
    },
    inventory: {
      allowNegativeStock: asBoolean(
        settings.get("inventory.allow_negative_stock"),
        false,
      ),
    },
    pricing: {
      rounding: asString(settings.get("pricing.rounding"), "ROUND_HALF_UP"),
    },
    aiAssistantEnabled: asBoolean(
      settings.get("ai_assistant_enabled"),
      false,
    ),
  };
}

async function loadSettings(): Promise<SettingsDTO> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("business_settings")
    .select("setting_key, setting_value");
  if (error) throw mapSupabaseError(error);
  const map = new Map(
    (data ?? []).map((row) => [row.setting_key, row.setting_value]),
  );
  return buildSettings(map);
}

export const getSettings = cache(loadSettings);

export async function getBusinessProfile(): Promise<BusinessProfile> {
  const settings = await getSettings();
  return {
    name: settings.business.name,
    address: settings.business.address,
    phone: settings.business.phone,
    email: settings.business.email,
    logoPath: settings.business.logoPath,
    receiptFooter: settings.receipt.footer,
    showLogo: settings.receipt.showLogo,
    showQr: settings.receipt.showQr,
    paper: settings.receipt.paper,
  };
}

export function getBusinessLogoUrl(path: string | null): string | null {
  if (!path) return null;
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(
    /\/+$/,
    "",
  );
  if (!base) return null;
  return `${base}/storage/v1/object/public/${LOGO_BUCKET}/${path}`;
}

export async function getDefaultDueHours(): Promise<number> {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("business_settings")
    .select("setting_value")
    .eq("setting_key", "order.default_due_hours")
    .maybeSingle();

  const value = data?.setting_value;
  if (typeof value === "number" && value >= 1 && value <= 720) {
    return value;
  }
  return 48;
}

export async function updateSettings(
  rawInput: unknown,
  context: AuthContext,
): Promise<SettingsUpdateResult> {
  requirePermission(context, "settings.manage");
  const input: SettingsUpdateInput = parseInput(settingsUpdateSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("save_business_settings", {
    p_settings: input.settings as Json,
    p_reason: input.reason ?? null,
  });
  if (error) throw mapSupabaseError(error);
  const updated =
    data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  return {
    settings: await loadSettings(),
    updated,
  };
}

export async function uploadBusinessLogo(
  file: unknown,
  context: AuthContext,
): Promise<LogoUploadResult> {
  requirePermission(context, "settings.manage");
  enforceRateLimit(`logo-upload:${context.userId}`, {
    limit: 10,
    windowMs: 60_000,
  });

  if (!(file instanceof File)) {
    throw new AppError("VALIDATION_ERROR", 400, "File logo wajib diisi.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const { extension } = validateLogoUpload({
    type: file.type,
    size: file.size,
    bytes,
  });

  const current = await getSettings();
  const path = `logo/${randomUUID()}.${extension}`;
  const admin = createAdminSupabaseClient();
  const { error: uploadError } = await admin.storage
    .from(LOGO_BUCKET)
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (uploadError) {
    throw new AppError(
      "INTERNAL_ERROR",
      500,
      "Logo gagal diunggah. Pastikan penyimpanan logo sudah dikonfigurasi.",
    );
  }

  const supabase = await createServerSupabaseClient();
  const { error: saveError } = await supabase.rpc("set_business_logo_path", {
    p_logo_path: path,
  });
  if (saveError) {
    try {
      await admin.storage.from(LOGO_BUCKET).remove([path]);
    } catch {
      // Abaikan kegagalan pembersihan file yatim.
    }
    throw mapSupabaseError(saveError);
  }

  if (current.business.logoPath && current.business.logoPath !== path) {
    try {
      await admin.storage.from(LOGO_BUCKET).remove([current.business.logoPath]);
    } catch {
      // Logo lama gagal dihapus; logo baru tetap aktif.
    }
  }

  return {
    logo_path: path,
    url: getBusinessLogoUrl(path),
  };
}

export async function removeBusinessLogo(
  context: AuthContext,
): Promise<LogoUploadResult> {
  requirePermission(context, "settings.manage");
  const current = await getSettings();
  const oldPath = current.business.logoPath;
  if (!oldPath) {
    return { logo_path: null, url: null };
  }
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("set_business_logo_path", {
    p_logo_path: null,
  });
  if (error) throw mapSupabaseError(error);

  try {
    const admin = createAdminSupabaseClient();
    await admin.storage.from(LOGO_BUCKET).remove([oldPath]);
  } catch {
    // File lama gagal dihapus; path logo sudah dikosongkan di database.
  }
  return { logo_path: null, url: null };
}
