import "server-only";

import { requirePermission } from "@/lib/auth/authorize";
import { getAuthContext, type AuthContext } from "@/lib/auth/context";
import { AppError } from "@/lib/errors";
import type { PermissionCode } from "@/lib/permissions/codes";

export async function getApiAuth(
  permission?: PermissionCode,
): Promise<AuthContext> {
  const context = await getAuthContext();

  if (!context) {
    throw new AppError(
      "UNAUTHENTICATED",
      401,
      "Sesi tidak valid. Silakan masuk kembali.",
    );
  }

  if (!context.isActive) {
    throw new AppError("ACCOUNT_INACTIVE", 403, "Akun Anda tidak aktif.");
  }

  if (permission) {
    requirePermission(context, permission);
  }

  return context;
}

export function getQueryObject(request: Request): Record<string, string> {
  const url = new URL(request.url);
  const result: Record<string, string> = {};

  for (const [key, value] of url.searchParams.entries()) {
    result[key] = value;
  }

  return result;
}

export async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 200_000) {
    throw new AppError("VALIDATION_ERROR", 400, "Payload terlalu besar.");
  }

  const text = await request.text();
  if (!text.trim()) {
    throw new AppError("VALIDATION_ERROR", 400, "Body JSON wajib diisi.");
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppError("VALIDATION_ERROR", 400, "Format JSON tidak valid.");
  }
}

export async function readOptionalJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppError("VALIDATION_ERROR", 400, "Format JSON tidak valid.");
  }
}

export function getRequestOrigin(request: Request): string {
  const proto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host");
  if (host) {
    return `${proto || "https"}://${host}`;
  }
  return new URL(request.url).origin;
}
