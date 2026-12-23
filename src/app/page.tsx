import { redirect } from "next/navigation";

import { getAuthContext } from "@/lib/auth/context";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  if (!context.isActive) {
    redirect("/akun-nonaktif");
  }

  redirect("/dashboard");
}
