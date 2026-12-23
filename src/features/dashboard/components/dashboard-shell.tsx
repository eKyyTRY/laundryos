"use client";

import {
  ChevronRight,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import type { PermissionCode, RoleName } from "@/lib/permissions/codes";
import { cn } from "@/lib/utils/cn";

import { findNavItem } from "../navigation";
import { SidebarNav } from "./sidebar-nav";
import { UserMenu } from "./user-menu";

type DashboardShellProps = {
  user: {
    fullName: string;
    email: string;
    role: RoleName;
  };
  permissions: PermissionCode[];
  children: ReactNode;
};

export function DashboardShell({
  user,
  permissions,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen]);

  const currentItem = findNavItem(pathname);
  const currentTitle = currentItem?.label ?? "Dasbor";

  return (
    <div className="min-h-svh bg-background">
      <a
        href="#konten"
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Lewati ke konten utama
      </a>

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-border bg-surface transition-[width] duration-200 lg:flex",
          collapsed ? "w-[72px]" : "w-64",
        )}
      >
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-border px-4",
            collapsed && "justify-center px-0",
          )}
        >
          <Logo compact={collapsed} href="/dashboard" />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-3">
          <SidebarNav permissions={permissions} collapsed={collapsed} />
        </div>
        <div className="shrink-0 border-t border-border p-3">
          <button
            type="button"
            onClick={() => setCollapsed((current) => !current)}
            aria-label={
              collapsed ? "Perlebar sidebar" : "Perkecil sidebar"
            }
            title={collapsed ? "Perlebar sidebar" : "Perkecil sidebar"}
            className={cn(
              "flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              collapsed && "justify-center px-0",
            )}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-[18px]" />
            ) : (
              <>
                <PanelLeftClose aria-hidden="true" className="size-[18px]" />
                <span>Perkecil sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>

      <div
        className={cn(
          "flex min-h-svh flex-col transition-[padding] duration-200",
          collapsed ? "lg:pl-[72px]" : "lg:pl-64",
        )}
      >
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Buka navigasi"
              onClick={() => setMobileOpen(true)}
            >
              <Menu aria-hidden="true" />
            </Button>
            <nav
              aria-label="Breadcrumb"
              className="flex min-w-0 items-center gap-1.5 text-sm"
            >
              <span className="hidden text-muted-foreground sm:inline">
                LaundryOS
              </span>
              <ChevronRight
                aria-hidden="true"
                className="hidden size-4 shrink-0 text-muted-foreground sm:block"
              />
              <span className="truncate font-medium text-foreground">
                {currentTitle}
              </span>
            </nav>
          </div>

          <UserMenu
            fullName={user.fullName}
            email={user.email}
            role={user.role}
          />
        </header>

        <main id="konten" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1400px]">{children}</div>
        </main>
      </div>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigasi utama"
        >
          <button
            type="button"
            aria-label="Tutup navigasi"
            className="absolute inset-0 bg-foreground/40 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface shadow-md">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
              <span onClick={() => setMobileOpen(false)}>
                <Logo href="/dashboard" />
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Tutup navigasi"
                onClick={() => setMobileOpen(false)}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3">
              <SidebarNav
                permissions={permissions}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
            <div className="shrink-0 border-t border-border px-4 py-3">
              <p className="truncate text-sm font-medium text-foreground">
                {user.fullName}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {user.email}
              </p>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
