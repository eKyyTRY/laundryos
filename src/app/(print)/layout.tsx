import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function PrintLayout({ children }: { children: ReactNode }) {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  return (
    <div className="min-h-svh bg-surface-subtle text-foreground print:bg-white">
      {children}
    </div>
  );
}
