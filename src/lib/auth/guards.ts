import "server-only";

import { forbidden, redirect } from "next/navigation";

import type { PermissionCode } from "@/lib/permissions/codes";

import { getAuthContext, type AuthContext } from "./context";

export async function requirePageAuth(): Promise<AuthContext> {
  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  if (!context.isActive) {
    redirect("/akun-nonaktif");
  }

  return context;
}

export async function requirePagePermission(
  permission: PermissionCode,
): Promise<AuthContext> {
  const context = await requirePageAuth();

  if (!context.permissions.has(permission)) {
    forbidden();
  }

  return context;
}
