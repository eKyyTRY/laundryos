import "server-only";

import { cache } from "react";

import {
  isPermissionCode,
  isRoleName,
  type PermissionCode,
  type RoleName,
} from "@/lib/permissions/codes";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type AuthContext = {
  userId: string;
  email: string;
  fullName: string;
  role: RoleName;
  permissions: ReadonlySet<PermissionCode>;
  isActive: boolean;
  profileId: string;
};

export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, email, full_name, role_id, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return null;
  }

  const { data: role, error: roleError } = await supabase
    .from("roles")
    .select("name")
    .eq("id", profile.role_id)
    .maybeSingle();

  if (roleError || !role || !isRoleName(role.name)) {
    return null;
  }

  let permissions = new Set<PermissionCode>();

  if (profile.is_active) {
    const { data: rolePermissions } = await supabase
      .from("role_permissions")
      .select("permission_id")
      .eq("role_id", profile.role_id);

    const permissionIds = (rolePermissions ?? []).map(
      (item) => item.permission_id,
    );

    if (permissionIds.length > 0) {
      const { data: permissionRows } = await supabase
        .from("permissions")
        .select("code")
        .in("id", permissionIds);

      permissions = new Set(
        (permissionRows ?? [])
          .map((item) => item.code)
          .filter((code): code is PermissionCode => isPermissionCode(code)),
      );
    }
  }

  return {
    userId: user.id,
    email: profile.email || user.email || "",
    fullName: profile.full_name,
    role: role.name,
    permissions,
    isActive: profile.is_active,
    profileId: profile.id,
  };
});
