"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { isAppError } from "@/lib/errors";
import {
  requestPasswordReset,
  signInWithPassword,
  signOut,
  updatePassword,
} from "@/services/auth.service";

import type { AuthActionState } from "./action-state";

function toErrorState(error: unknown): AuthActionState {
  if (isAppError(error)) {
    return {
      status: "error",
      message: error.message,
      fieldErrors: error.fieldErrors,
    };
  }

  return {
    status: "error",
    message: "Terjadi kendala. Coba lagi beberapa saat lagi.",
  };
}

export async function loginAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  try {
    await signInWithPassword({
      email: formData.get("email"),
      password: formData.get("password"),
    });
  } catch (error) {
    return toErrorState(error);
  }

  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  await signOut();
  redirect("/login");
}

export async function forgotPasswordAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  try {
    const headerList = await headers();
    const origin =
      headerList.get("origin") ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "http://localhost:3000";

    await requestPasswordReset(String(formData.get("email") ?? ""), origin);
  } catch (error) {
    return toErrorState(error);
  }

  return {
    status: "success",
    message:
      "Jika email terdaftar, tautan reset password sudah dikirim. Periksa kotak masuk Anda.",
  };
}

export async function resetPasswordAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  try {
    await updatePassword({
      password: formData.get("password"),
      confirmPassword: formData.get("confirmPassword"),
    });
  } catch (error) {
    return toErrorState(error);
  }

  redirect("/login?reset=success");
}
