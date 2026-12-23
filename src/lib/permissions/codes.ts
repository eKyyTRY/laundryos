export const ROLE_NAMES = ["OWNER", "ADMIN", "OPERATOR"] as const;

export type RoleName = (typeof ROLE_NAMES)[number];

export const PERMISSION_CODES = [
  "dashboard.view",
  "dashboard.financial.view",
  "orders.view",
  "orders.create",
  "orders.update",
  "orders.cancel",
  "orders.correct",
  "orders.recalculate",
  "customers.view",
  "customers.manage",
  "services.view",
  "services.manage",
  "workflow.view",
  "workflow.transition",
  "workflow.correct",
  "payments.view",
  "payments.manage",
  "payments.verify",
  "payments.reverse",
  "expenses.view",
  "expenses.create",
  "expenses.manage",
  "inventory.view",
  "inventory.manage",
  "employees.view",
  "employees.manage",
  "qc.view",
  "qc.perform",
  "reports.operational.view",
  "reports.financial.view",
  "reports.export",
  "settings.view",
  "settings.manage",
  "audit.view",
  "notifications.view",
  "qr.scan",
  "ai.use",
] as const;

export type PermissionCode = (typeof PERMISSION_CODES)[number];

export const ROLE_LABELS: Record<RoleName, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  OPERATOR: "Operator",
};

/**
 * Matrix ini adalah sumber seed dan test. Otorisasi runtime tetap membaca
 * permission dari database (profiles -> roles -> role_permissions -> permissions).
 */
export const ROLE_PERMISSIONS: Record<RoleName, readonly PermissionCode[]> = {
  OWNER: PERMISSION_CODES,
  ADMIN: [
    "dashboard.view",
    "orders.view",
    "orders.create",
    "orders.update",
    "orders.cancel",
    "orders.recalculate",
    "customers.view",
    "customers.manage",
    "services.view",
    "workflow.view",
    "workflow.transition",
    "payments.view",
    "payments.manage",
    "payments.verify",
    "expenses.view",
    "expenses.create",
    "inventory.view",
    "qc.view",
    "qc.perform",
    "reports.operational.view",
    "reports.export",
    "notifications.view",
    "qr.scan",
    "ai.use",
  ],
  OPERATOR: [
    "dashboard.view",
    "orders.view",
    "customers.view",
    "services.view",
    "workflow.view",
    "workflow.transition",
    "inventory.view",
    "qc.view",
    "qc.perform",
    "notifications.view",
    "qr.scan",
  ],
};

export function isRoleName(value: string): value is RoleName {
  return (ROLE_NAMES as readonly string[]).includes(value);
}

export function isPermissionCode(value: string): value is PermissionCode {
  return (PERMISSION_CODES as readonly string[]).includes(value);
}
