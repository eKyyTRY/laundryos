import { describe, expect, it } from "vitest";

import {
  findNavItem,
  getVisibleNavGroups,
} from "@/features/dashboard/navigation";
import {
  PERMISSION_CODES,
  ROLE_NAMES,
  ROLE_PERMISSIONS,
  isPermissionCode,
  isRoleName,
} from "@/lib/permissions/codes";
import {
  hasPermission,
  permissionsForRole,
} from "@/lib/permissions/check";

const OWNER_ONLY_PERMISSIONS = [
  "dashboard.financial.view",
  "orders.correct",
  "services.manage",
  "workflow.correct",
  "payments.reverse",
  "expenses.manage",
  "inventory.manage",
  "employees.view",
  "employees.manage",
  "reports.financial.view",
  "settings.view",
  "settings.manage",
  "audit.view",
] as const;

describe("permission matrix", () => {
  it("OWNER memiliki seluruh permission", () => {
    expect([...ROLE_PERMISSIONS.OWNER].sort()).toEqual(
      [...PERMISSION_CODES].sort(),
    );
  });

  it("ADMIN tidak memiliki permission khusus OWNER", () => {
    for (const code of OWNER_ONLY_PERMISSIONS) {
      expect(ROLE_PERMISSIONS.ADMIN).not.toContain(code);
    }
  });

  it("ADMIN dapat mengelola pesanan, pembayaran, dan pengeluaran terbatas", () => {
    for (const code of [
      "orders.create",
      "orders.cancel",
      "customers.manage",
      "payments.manage",
      "payments.verify",
      "expenses.create",
      "reports.export",
    ] as const) {
      expect(ROLE_PERMISSIONS.ADMIN).toContain(code);
    }
  });

  it("OPERATOR hanya memiliki permission operasional", () => {
    for (const code of [
      "payments.view",
      "expenses.view",
      "reports.operational.view",
      "orders.create",
      "customers.manage",
      "settings.view",
      "employees.view",
    ] as const) {
      expect(ROLE_PERMISSIONS.OPERATOR).not.toContain(code);
    }

    for (const code of [
      "dashboard.view",
      "orders.view",
      "workflow.view",
      "workflow.transition",
      "qc.view",
      "qc.perform",
      "qr.scan",
    ] as const) {
      expect(ROLE_PERMISSIONS.OPERATOR).toContain(code);
    }
  });

  it("semua permission pada matrix adalah kode yang valid", () => {
    for (const role of ROLE_NAMES) {
      for (const code of ROLE_PERMISSIONS[role]) {
        expect(isPermissionCode(code)).toBe(true);
      }
      expect(new Set(ROLE_PERMISSIONS[role]).size).toBe(
        ROLE_PERMISSIONS[role].length,
      );
    }
  });

  it("validasi role name dan permission code", () => {
    expect(isRoleName("OWNER")).toBe(true);
    expect(isRoleName("MANAGER")).toBe(false);
    expect(isPermissionCode("orders.view")).toBe(true);
    expect(isPermissionCode("orders.delete")).toBe(false);
  });
});

describe("permission helpers", () => {
  it("hasPermission bekerja untuk array dan Set", () => {
    const permissions = permissionsForRole(ROLE_PERMISSIONS.ADMIN);

    expect(hasPermission(permissions, "orders.create")).toBe(true);
    expect(hasPermission(permissions, "settings.manage")).toBe(false);
    expect(hasPermission(ROLE_PERMISSIONS.OPERATOR, "qr.scan")).toBe(true);
    expect(hasPermission(ROLE_PERMISSIONS.OPERATOR, "payments.view")).toBe(
      false,
    );
  });
});

describe("navigation visibility", () => {
  it("OPERATOR tidak melihat menu Keuangan, Laporan, Karyawan, dan Pengaturan", () => {
    const groups = getVisibleNavGroups(
      permissionsForRole(ROLE_PERMISSIONS.OPERATOR),
    );
    const labels = groups.map((group) => group.label);
    const hrefs = groups.flatMap((group) =>
      group.items.map((item) => item.href),
    );

    expect(labels).not.toContain("Keuangan");
    expect(
      groups.find((group) => group.label === "Administrasi")?.items.map(
        (item) => item.href,
      ),
    ).toEqual(["/notifications"]);
    expect(hrefs).toContain("/dashboard");
    expect(hrefs).toContain("/orders");
    expect(hrefs).toContain("/quality-control");
    expect(hrefs).toContain("/scan");
    expect(hrefs).not.toContain("/finance");
    expect(hrefs).not.toContain("/settings");
  });

  it("ADMIN melihat Keuangan tetapi tidak melihat menu khusus OWNER", () => {
    const groups = getVisibleNavGroups(
      permissionsForRole(ROLE_PERMISSIONS.ADMIN),
    );
    const hrefs = groups.flatMap((group) =>
      group.items.map((item) => item.href),
    );

    expect(hrefs).toContain("/finance");
    expect(hrefs).toContain("/reports");
    expect(hrefs).not.toContain("/employees");
    expect(hrefs).not.toContain("/settings");
  });

  it("OWNER melihat seluruh menu", () => {
    const groups = getVisibleNavGroups(
      permissionsForRole(ROLE_PERMISSIONS.OWNER),
    );
    const hrefs = groups.flatMap((group) =>
      group.items.map((item) => item.href),
    );

    expect(hrefs).toEqual(
      expect.arrayContaining([
        "/dashboard",
        "/orders",
        "/operations",
        "/scan",
        "/customers",
        "/services",
        "/quality-control",
        "/inventory",
        "/finance",
        "/reports",
        "/employees",
        "/notifications",
        "/audit",
        "/settings",
      ]),
    );
  });

  it("findNavItem mencocokkan path bersarang dan mengabaikan path tak dikenal", () => {
    expect(findNavItem("/orders")?.label).toBe("Pesanan");
    expect(findNavItem("/orders/abc-123")?.label).toBe("Pesanan");
    expect(findNavItem("/quality-control/qc-1")?.label).toBe("Quality Control");
    expect(findNavItem("/tidak-ada")).toBeUndefined();
    expect(findNavItem("/")).toBeUndefined();
  });
});
