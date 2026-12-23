"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils/cn";
import type { PermissionCode } from "@/lib/permissions/codes";

import { getVisibleNavGroups } from "../navigation";

type SidebarNavProps = {
  permissions: PermissionCode[];
  collapsed?: boolean;
  onNavigate?: () => void;
};

export function SidebarNav({
  permissions,
  collapsed = false,
  onNavigate,
}: SidebarNavProps) {
  const pathname = usePathname();
  const groups = getVisibleNavGroups(new Set(permissions));

  return (
    <nav aria-label="Navigasi utama" className="flex flex-col gap-1">
      {groups.map((group, groupIndex) => (
        <div
          key={group.label}
          className={cn(groupIndex > 0 && "mt-3 border-t border-border pt-3")}
        >
          {collapsed ? (
            <span className="sr-only">{group.label}</span>
          ) : (
            <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {group.label}
            </p>
          )}
          <ul className="space-y-1">
            {group.items.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface lg:h-10",
                      collapsed && "justify-center px-0",
                      active
                        ? "bg-secondary text-secondary-foreground"
                        : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
                    )}
                  >
                    <Icon aria-hidden="true" className="size-[18px] shrink-0" />
                    <span className={cn("truncate", collapsed && "sr-only")}>
                      {item.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
