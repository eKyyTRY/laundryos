import {
  BarChart3,
  Bell,
  ClipboardCheck,
  ClipboardList,
  LayoutDashboard,
  Package,
  QrCode,
  Settings,
  ShieldCheck,
  Shirt,
  UserCog,
  Users,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import type { PermissionCode } from "@/lib/permissions/codes";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  permission: PermissionCode;
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Utama",
    items: [
      {
        label: "Dasbor",
        href: "/dashboard",
        icon: LayoutDashboard,
        permission: "dashboard.view",
      },
      {
        label: "Pesanan",
        href: "/orders",
        icon: ClipboardList,
        permission: "orders.view",
      },
      {
        label: "Operasional",
        href: "/operations",
        icon: Workflow,
        permission: "workflow.view",
      },
      {
        label: "Scan QR",
        href: "/scan",
        icon: QrCode,
        permission: "qr.scan",
      },
    ],
  },
  {
    label: "Data & Layanan",
    items: [
      {
        label: "Pelanggan",
        href: "/customers",
        icon: Users,
        permission: "customers.view",
      },
      {
        label: "Layanan",
        href: "/services",
        icon: Shirt,
        permission: "services.view",
      },
      {
        label: "Quality Control",
        href: "/quality-control",
        icon: ClipboardCheck,
        permission: "qc.view",
      },
      {
        label: "Inventaris",
        href: "/inventory",
        icon: Package,
        permission: "inventory.view",
      },
    ],
  },
  {
    label: "Keuangan",
    items: [
      {
        label: "Keuangan",
        href: "/finance",
        icon: Wallet,
        permission: "payments.view",
      },
      {
        label: "Laporan",
        href: "/reports",
        icon: BarChart3,
        permission: "reports.operational.view",
      },
    ],
  },
  {
    label: "Administrasi",
    items: [
      {
        label: "Karyawan",
        href: "/employees",
        icon: UserCog,
        permission: "employees.view",
      },
      {
        label: "Notifikasi",
        href: "/notifications",
        icon: Bell,
        permission: "notifications.view",
      },
      {
        label: "Audit Log",
        href: "/audit",
        icon: ShieldCheck,
        permission: "audit.view",
      },
      {
        label: "Pengaturan",
        href: "/settings",
        icon: Settings,
        permission: "settings.view",
      },
    ],
  },
];

export function getVisibleNavGroups(
  permissions: ReadonlySet<PermissionCode>,
): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    label: group.label,
    items: group.items.filter((item) => permissions.has(item.permission)),
  })).filter((group) => group.items.length > 0);
}

export function findNavItem(pathname: string): NavItem | undefined {
  let match: NavItem | undefined;

  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      const isMatch =
        pathname === item.href || pathname.startsWith(`${item.href}/`);
      if (isMatch && (!match || item.href.length > match.href.length)) {
        match = item;
      }
    }
  }

  return match;
}
