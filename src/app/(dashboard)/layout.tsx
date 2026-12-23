import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { DashboardShell } from "@/features/dashboard/components/dashboard-shell";
import { requirePageAuth } from "@/lib/auth/guards";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const context = await requirePageAuth();

  return (
    <DashboardShell
      user={{
        fullName: context.fullName,
        email: context.email,
        role: context.role,
      }}
      permissions={Array.from(context.permissions)}
    >
      {children}
    </DashboardShell>
  );
}
