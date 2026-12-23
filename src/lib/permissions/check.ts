import type { PermissionCode } from "./codes";

export function hasPermission(
  permissions: ReadonlySet<PermissionCode> | readonly PermissionCode[],
  code: PermissionCode,
): boolean {
  if (Array.isArray(permissions)) {
    return permissions.includes(code);
  }
  return (permissions as ReadonlySet<PermissionCode>).has(code);
}

export function permissionsForRole(
  permissions: readonly PermissionCode[],
): ReadonlySet<PermissionCode> {
  return new Set(permissions);
}
