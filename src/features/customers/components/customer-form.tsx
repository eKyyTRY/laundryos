"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, LoaderCircle, Save } from "lucide-react";
import { useActionState, useEffect } from "react";
import { useForm } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  initialFormState,
  type FormActionState,
} from "@/features/shared/form-state";
import {
  customerFormSchema,
  type CustomerFormInput,
} from "@/lib/validations/customer";

type CustomerFormProps = {
  action: (
    state: FormActionState,
    formData: FormData,
  ) => Promise<FormActionState>;
  defaultValues: CustomerFormInput;
  hiddenFields?: Record<string, string>;
  submitLabel: string;
};

const FIELD_NAMES = ["name", "phone", "address", "notes"] as const;

export function CustomerForm({
  action,
  defaultValues,
  hiddenFields = {},
  submitLabel,
}: CustomerFormProps) {
  const [state, formAction, isPending] = useActionState(
    action,
    initialFormState,
  );
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CustomerFormInput>({
    resolver: zodResolver(customerFormSchema),
    defaultValues,
  });

  useEffect(() => {
    if (state.status !== "error" || !state.fieldErrors) return;
    for (const field of FIELD_NAMES) {
      const message = state.fieldErrors[field]?.[0];
      if (message) {
        setError(field, { type: "server", message });
      }
    }
  }, [state, setError]);

  function onSubmit(values: CustomerFormInput) {
    const formData = new FormData();
    for (const [key, value] of Object.entries(hiddenFields)) {
      formData.set(key, value);
    }
    formData.set("name", values.name);
    formData.set("phone", values.phone);
    formData.set("address", values.address);
    formData.set("notes", values.notes);
    formAction(formData);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="name">Nama pelanggan</Label>
        <Input
          id="name"
          autoComplete="name"
          placeholder="cth. Budi Santoso"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? "name-error" : undefined}
          {...register("name")}
        />
        {errors.name ? (
          <p id="name-error" role="alert" className="text-sm text-danger">
            {errors.name.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="phone">Nomor telepon</Label>
        <Input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="cth. 081234567890"
          aria-invalid={Boolean(errors.phone)}
          aria-describedby={
            errors.phone ? "phone-error" : "phone-help"
          }
          {...register("phone")}
        />
        {errors.phone ? (
          <p id="phone-error" role="alert" className="text-sm text-danger">
            {errors.phone.message}
          </p>
        ) : (
          <p id="phone-help" className="text-xs text-muted-foreground">
            Gunakan nomor yang aktif di WhatsApp agar mudah dicari.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="address">Alamat</Label>
        <Textarea
          id="address"
          placeholder="cth. Jl. Melati No. 10, Kel. Sukamaju"
          aria-invalid={Boolean(errors.address)}
          aria-describedby={errors.address ? "address-error" : undefined}
          {...register("address")}
        />
        {errors.address ? (
          <p id="address-error" role="alert" className="text-sm text-danger">
            {errors.address.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Catatan</Label>
        <Textarea
          id="notes"
          placeholder="cth. Pelanggan langganan, minta pewangi lembut"
          aria-invalid={Boolean(errors.notes)}
          aria-describedby={errors.notes ? "notes-error" : undefined}
          {...register("notes")}
        />
        {errors.notes ? (
          <p id="notes-error" role="alert" className="text-sm text-danger">
            {errors.notes.message}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <Save aria-hidden="true" />
          )}
          {isPending ? "Menyimpan..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
