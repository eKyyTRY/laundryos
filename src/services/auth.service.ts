import "server-only";

import { AppError } from "@/lib/errors";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from "@/lib/validations/auth";

export async function signInWithPassword(input: unknown) {
  const parsed = loginSchema.safeParse(input);

  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Validasi gagal.",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  let supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>;
  try {
    supabase = await createServerSupabaseClient();
  } catch {
    throw new AppError(
      "CONFIG_ERROR",
      500,
      "Layanan autentikasi belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local lalu jalankan ulang aplikasi.",
    );
  }

  let authResult: Awaited<
    ReturnType<typeof supabase.auth.signInWithPassword>
  >;
  try {
    authResult = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
  } catch {
    throw new AppError(
      "AUTH_UNAVAILABLE",
      503,
      "Tidak dapat terhubung ke layanan autentikasi. Pastikan Supabase berjalan lalu coba lagi.",
    );
  }

  const { data, error } = authResult;
  if (error || !data.user) {
    const errorName = error?.name ?? "";
    const errorMessage = (error?.message ?? "").toLowerCase();
    const status = typeof error?.status === "number" ? error.status : null;
    const isNetworkError =
      status === 0 ||
      errorName === "AuthRetryableFetchError" ||
      errorMessage.includes("failed to fetch") ||
      errorMessage.includes("fetch failed") ||
      errorMessage.includes("network") ||
      errorMessage.includes("econnrefused");
    if (isNetworkError) {
      throw new AppError(
        "AUTH_UNAVAILABLE",
        503,
        "Tidak dapat terhubung ke layanan autentikasi. Pastikan Supabase berjalan lalu coba lagi.",
      );
    }
    throw new AppError("INVALID_CREDENTIALS", 401, "Email atau password salah.");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError) {
    await supabase.auth.signOut();
    throw new AppError(
      "INTERNAL_ERROR",
      500,
      "Gagal memeriksa profil akun. Pastikan database sudah dimigrasi dan di-seed.",
    );
  }

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    throw new AppError(
      "ACCOUNT_INACTIVE",
      403,
      "Akun Anda tidak aktif. Hubungi owner.",
    );
  }

  return { userId: data.user.id };
}

export async function signOut() {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
}

export async function requestPasswordReset(email: string, origin: string) {
  const parsed = forgotPasswordSchema.safeParse({ email });

  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Validasi gagal.",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const supabase = await createServerSupabaseClient();
  const redirectTo = `${origin}/auth/callback?next=/reset-password`;

  // Respons selalu generik untuk mencegah enumerasi email.
  await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo });

  return { success: true };
}

export async function updatePassword(input: unknown) {
  const parsed = resetPasswordSchema.safeParse(input);

  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Validasi gagal.",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new AppError(
      "UNAUTHENTICATED",
      401,
      "Sesi reset password tidak valid. Minta tautan baru.",
    );
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    throw new AppError(
      "PASSWORD_UPDATE_FAILED",
      422,
      "Password gagal diperbarui. Coba lagi beberapa saat lagi.",
    );
  }

  await supabase.auth.signOut();

  return { success: true };
}
