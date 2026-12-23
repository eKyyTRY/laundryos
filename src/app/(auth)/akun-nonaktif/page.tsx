import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { logoutAction } from "@/features/auth/actions";
import { getAuthContext } from "@/lib/auth/context";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Akun Nonaktif",
};

export const dynamic = "force-dynamic";

export default async function InactiveAccountPage() {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  if (context.isActive) {
    redirect("/dashboard");
  }

  return (
    <Card>
      <CardHeader className="space-y-1.5">
        <div className="mb-2 flex size-11 items-center justify-center rounded-lg bg-danger-soft text-danger-soft-foreground">
          <ShieldAlert aria-hidden="true" className="size-5" />
        </div>
        <CardTitle className="text-xl">Akun Anda tidak aktif</CardTitle>
        <CardDescription>
          Akses ke LaundryOS untuk akun {context.email} sedang dinonaktifkan.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <Alert variant="warning">
          <AlertDescription>
            Hubungi owner untuk mengaktifkan kembali akun Anda. Setelah aktif,
            silakan masuk kembali.
          </AlertDescription>
        </Alert>
        <form action={logoutAction}>
          <Button type="submit" variant="outline" className="w-full">
            Keluar dari akun
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
