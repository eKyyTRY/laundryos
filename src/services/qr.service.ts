import "server-only";

import { requirePermission } from "@/lib/auth/authorize";
import type { AuthContext } from "@/lib/auth/context";
import { AppError } from "@/lib/errors";
import {
  buildQrPayload,
  encryptQrToken,
  generateQrToken,
  hashQrToken,
} from "@/lib/qr/token";
import { enforceRateLimit } from "@/lib/rate-limit";
import { mapSupabaseError } from "@/lib/rpc";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";
import { idParamSchema } from "@/lib/validations/common";
import type { Json } from "@/types/database.types";

import { getOrder, type OrderDetailDTO } from "./order.service";

export type RotateQrResult = {
  order_id: string;
  generated_at: string;
  payload: string;
};

export type RevokeQrResult = {
  order_id: string;
  revoked_at: string;
};

function jsonRecord(value: Json | null): Record<string, Json | undefined> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>;
  }
  throw new AppError("INTERNAL_ERROR", 500, "Respons server tidak valid.");
}

export function extractQrToken(raw: string): string {
  const trimmed = raw.trim();
  let token = trimmed;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      token = new URL(trimmed).searchParams.get("token") ?? "";
    } catch {
      token = "";
    }
  } else if (trimmed.includes("token=")) {
    const value = trimmed.split("token=")[1]?.split("&")[0] ?? "";
    try {
      token = decodeURIComponent(value);
    } catch {
      token = "";
    }
  }

  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) {
    throw new AppError("VALIDATION_ERROR", 400, "Token QR tidak valid.");
  }

  return token;
}

export async function resolveQr(
  rawToken: string,
  context: AuthContext,
): Promise<OrderDetailDTO> {
  requirePermission(context, "qr.scan");
  enforceRateLimit(`qr-resolve:${context.userId}`, {
    limit: 60,
    windowMs: 60_000,
  });
  const token = extractQrToken(rawToken);
  const tokenHash = hashQrToken(token);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("resolve_order_qr", {
    p_token_hash: tokenHash,
  });

  if (error) throw mapSupabaseError(error);

  const record = jsonRecord(data);
  return getOrder(String(record.order_id), context);
}

export async function rotateOrderQr(
  orderId: string,
  context: AuthContext,
): Promise<RotateQrResult> {
  requirePermission(context, "orders.update");
  const { id } = parseInput(idParamSchema, { id: orderId });
  const token = generateQrToken();
  const tokenHash = hashQrToken(token);
  let tokenCiphertext: string;
  try {
    tokenCiphertext = encryptQrToken(token);
  } catch {
    throw new AppError(
      "INTERNAL_ERROR",
      500,
      "Konfigurasi keamanan QR belum lengkap.",
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("rotate_order_qr", {
    p_order_id: id,
    p_token_hash: tokenHash,
    p_token_ciphertext: tokenCiphertext,
  });

  if (error) throw mapSupabaseError(error);

  const record = jsonRecord(data);
  return {
    order_id: id,
    generated_at: String(record.generated_at),
    payload: buildQrPayload(token),
  };
}

export async function revokeOrderQr(
  orderId: string,
  context: AuthContext,
): Promise<RevokeQrResult> {
  requirePermission(context, "orders.correct");
  const { id } = parseInput(idParamSchema, { id: orderId });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("revoke_order_qr", {
    p_order_id: id,
  });

  if (error) throw mapSupabaseError(error);

  const record = jsonRecord(data);
  return {
    order_id: id,
    revoked_at: String(record.revoked_at),
  };
}
