"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
import { useActionState, useEffect } from "react";
import {
  useFieldArray,
  useForm,
  type FieldPath,
} from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { saveQcTemplateAction } from "@/features/quality-control/actions";
import { initialFormState } from "@/features/shared/form-state";
import {
  qcTemplateFormSchema,
  type QcTemplateFormInput,
} from "@/lib/validations/quality-control";

type ServiceOption = { id: string; name: string };

type QcTemplateFormProps = {
  defaultValues: QcTemplateFormInput;
  hiddenFields?: Record<string, string>;
  services: ServiceOption[];
  submitLabel: string;
};

export function QcTemplateForm({
  defaultValues,
  hiddenFields = {},
  services,
  submitLabel,
}: QcTemplateFormProps) {
  const [state, formAction, isPending] = useActionState(
    saveQcTemplateAction,
    initialFormState,
  );
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<QcTemplateFormInput>({
    resolver: zodResolver(qcTemplateFormSchema),
    defaultValues,
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  useEffect(() => {
    if (state.status !== "error" || !state.fieldErrors) return;
    for (const [key, messages] of Object.entries(state.fieldErrors)) {
      const message = messages?.[0];
      if (message) {
        setError(key as FieldPath<QcTemplateFormInput>, {
          type: "server",
          message,
        });
      }
    }
  }, [state, setError]);

  function onSubmit(values: QcTemplateFormInput) {
    const formData = new FormData();
    for (const [key, value] of Object.entries(hiddenFields)) {
      formData.set(key, value);
    }
    formData.set("name", values.name);
    formData.set("service_id", values.service_id);
    formData.set("is_active", values.is_active ? "true" : "false");
    formData.set(
      "items",
      JSON.stringify(
        values.items.map((item) => ({
          label: item.label,
          is_required: item.is_required,
        })),
      ),
    );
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
        <Label htmlFor="name">Nama template</Label>
        <Input
          id="name"
          placeholder="cth. Pemeriksaan Standar"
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

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="service_id">Khusus layanan (opsional)</Label>
          <Select
            id="service_id"
            aria-invalid={Boolean(errors.service_id)}
            {...register("service_id")}
          >
            <option value="">Semua layanan</option>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </Select>
          <p className="text-xs text-muted-foreground">
            Template dengan layanan spesifik diprioritaskan saat QC.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="is_active">Status</Label>
          <Select
            id="is_active"
            {...register("is_active", {
              setValueAs: (value) => value === "true",
            })}
          >
            <option value="true">Aktif</option>
            <option value="false">Nonaktif</option>
          </Select>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <p className="text-sm font-medium text-foreground">Item checklist</p>
          <p className="text-xs text-muted-foreground">
            Item wajib harus lulus agar QC dinyatakan lulus.
          </p>
        </div>
        {typeof errors.items?.message === "string" ? (
          <p role="alert" className="text-sm text-danger">
            {errors.items.message}
          </p>
        ) : null}
        {fields.map((field, index) => (
          <div
            key={field.id}
            className="flex flex-col gap-3 rounded-lg border border-border bg-surface-subtle/40 p-4 sm:flex-row sm:items-end"
          >
            <div className="flex-1 space-y-2">
              <Label htmlFor={`items.${index}.label`}>
                Label item {index + 1}
              </Label>
              <Input
                id={`items.${index}.label`}
                placeholder="cth. Pakaian sudah bersih"
                aria-invalid={Boolean(errors.items?.[index]?.label)}
                {...register(`items.${index}.label`)}
              />
              {errors.items?.[index]?.label ? (
                <p role="alert" className="text-sm text-danger">
                  {errors.items[index]?.label?.message}
                </p>
              ) : null}
            </div>
            <label className="flex h-10 items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                className="size-4 rounded border-border"
                {...register(`items.${index}.is_required`)}
              />
              Wajib
            </label>
            {fields.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => remove(index)}
                aria-label={`Hapus item ${index + 1}`}
              >
                <Trash2 aria-hidden="true" />
                Hapus
              </Button>
            ) : null}
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() => append({ label: "", is_required: true })}
          disabled={fields.length >= 50}
        >
          <Plus aria-hidden="true" />
          Tambah item
        </Button>
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Save aria-hidden="true" />
        )}
        {isPending ? "Menyimpan..." : submitLabel}
      </Button>
    </form>
  );
}
