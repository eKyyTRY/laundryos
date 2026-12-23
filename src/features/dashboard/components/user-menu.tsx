"use client";

import { ChevronDown, LogOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { logoutAction } from "@/features/auth/actions";
import { ROLE_LABELS, type RoleName } from "@/lib/permissions/codes";
import { getInitials } from "@/lib/utils/format";

type UserMenuProps = {
  fullName: string;
  email: string;
  role: RoleName;
};

export function UserMenu({ fullName, email, role }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Menu akun ${fullName}`}
        className="flex h-10 items-center gap-2.5 rounded-md border border-transparent px-1.5 text-left transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface sm:pr-3"
      >
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground"
        >
          {getInitials(fullName)}
        </span>
        <span className="hidden min-w-0 flex-col sm:flex">
          <span className="max-w-36 truncate text-sm leading-tight font-medium text-foreground">
            {fullName}
          </span>
          <span className="text-xs leading-tight text-muted-foreground">
            {ROLE_LABELS[role]}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="hidden size-4 text-muted-foreground sm:block"
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Menu akun"
          className="absolute top-full right-0 z-50 mt-2 w-64 rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-md"
        >
          <div className="space-y-1 px-2.5 py-2">
            <p className="truncate text-sm font-semibold text-foreground">
              {fullName}
            </p>
            <p className="truncate text-xs text-muted-foreground">{email}</p>
            <Badge variant="secondary" className="mt-1">
              {ROLE_LABELS[role]}
            </Badge>
          </div>
          <div className="my-1 border-t border-border" />
          <form action={logoutAction}>
            <button
              type="submit"
              role="menuitem"
              className="flex h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-danger transition-colors hover:bg-danger-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogOut aria-hidden="true" className="size-4" />
              Keluar
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
