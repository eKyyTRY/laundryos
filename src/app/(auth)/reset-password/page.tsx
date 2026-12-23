import { CircleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Reset Password",
};

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  let user: { email?: string } | null = null;

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const result = await supabase.auth.getUser();
    user = result.data.user;
  }

  if (!user) {
    return (
      <Card>
        <CardHeader className="space-y-1.5">
          <CardTitle className="text-xl">Tautan tidak valid</CardTitle>
          <CardDescription>
            Sesi reset password tidak ditemukan atau sudah kedaluwarsa.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertDescription>
              Minta tautan reset password baru untuk melanjutkan.
            </AlertDescription>
          </Alert>
          <Link
            href="/forgot-password"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Minta tautan reset password
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-xl">Buat password baru</CardTitle>
        <CardDescription>
          Masukkan password baru untuk akun {user.email}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ResetPasswordForm />
      </CardContent>
    </Card>
  );
}
