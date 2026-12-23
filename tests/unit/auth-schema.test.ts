import { describe, expect, it } from "vitest";

import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from "@/lib/validations/auth";

describe("loginSchema", () => {
  it("menerima email valid dan menormalkan huruf besar serta spasi", () => {
    const result = loginSchema.safeParse({
      email: "  Owner@Laundry.ID ",
      password: "rahasia123",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("owner@laundry.id");
    }
  });

  it("menolak email tidak valid", () => {
    const result = loginSchema.safeParse({
      email: "bukan-email",
      password: "rahasia123",
    });

    expect(result.success).toBe(false);
  });

  it("menolak password terlalu pendek", () => {
    const result = loginSchema.safeParse({
      email: "owner@laundry.id",
      password: "123",
    });

    expect(result.success).toBe(false);
  });
});

describe("forgotPasswordSchema", () => {
  it("menolak email kosong dan tidak valid", () => {
    expect(forgotPasswordSchema.safeParse({ email: "" }).success).toBe(false);
    expect(forgotPasswordSchema.safeParse({ email: "x@y" }).success).toBe(
      false,
    );
    expect(
      forgotPasswordSchema.safeParse({ email: "owner@laundry.id" }).success,
    ).toBe(true);
  });
});

describe("resetPasswordSchema", () => {
  it("menerima password baru yang sesuai konfirmasi", () => {
    const result = resetPasswordSchema.safeParse({
      password: "passwordBaru123",
      confirmPassword: "passwordBaru123",
    });

    expect(result.success).toBe(true);
  });

  it("menolak password kurang dari 8 karakter", () => {
    const result = resetPasswordSchema.safeParse({
      password: "pendek",
      confirmPassword: "pendek",
    });

    expect(result.success).toBe(false);
  });

  it("menolak konfirmasi yang tidak sama", () => {
    const result = resetPasswordSchema.safeParse({
      password: "passwordBaru123",
      confirmPassword: "passwordLain123",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.confirmPassword).toContain(
        "Konfirmasi password tidak sama.",
      );
    }
  });
});
