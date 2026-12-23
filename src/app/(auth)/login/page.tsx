import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { LoginForm } from "@/features/auth/components/login-form";

export const metadata: Metadata = {
  title: "Masuk",
};

type LoginPageProps = {
  searchParams: Promise<{ reset?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { reset } = await searchParams;

  return (
    <Card>
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-xl">Masuk ke akun Anda</CardTitle>
        <CardDescription>
          Gunakan email dan password yang diberikan owner.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {reset === "success" ? (
          <Alert variant="success">
            <CheckCircle2 aria-hidden="true" />
            <AlertDescription>
              Password berhasil diperbarui. Silakan masuk dengan password baru.
            </AlertDescription>
          </Alert>
        ) : null}
        <LoginForm />
      </CardContent>
      <CardFooter className="justify-center">
        <Link
          href="/forgot-password"
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Lupa password?
        </Link>
      </CardFooter>
    </Card>
  );
}
