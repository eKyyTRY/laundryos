import "server-only";

import { AppError } from "@/lib/errors";
import type { PermissionCode } from "@/lib/permissions/codes";

import type { AuthContext } from "./context";

export function requirePermission(
  context: AuthContext,
  permission: PermissionCode,
): void {
  if (!context.isActive) {
    throw new AppError("ACCOUNT_INACTIVE", 403, "Akun Anda tidak aktif.");
  }

  if (!context.permissions.has(permission)) {
    throw new AppError("FORBIDDEN", 403, "Anda tidak memiliki akses.");
  }
}

export function requireAnyPermission(
  context: AuthContext,
  permissions: readonly PermissionCode[],
): void {
  if (!context.isActive) {
    throw new AppError("ACCOUNT_INACTIVE", 403, "Akun Anda tidak aktif.");
  }

  if (!permissions.some((permission) => context.permissions.has(permission))) {
    throw new AppError("FORBIDDEN", 403, "Anda tidak memiliki akses.");
  }
}
