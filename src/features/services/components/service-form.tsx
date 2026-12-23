"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, LoaderCircle, Save } from "lucide-react";
import { useActionState, useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  initialFormState,
  type FormActionState,
} from "@/features/shared/form-state";
import {
  PRICING_TYPES,
  PRICING_TYPE_LABELS,
} from "@/lib/domain/constants";
import {
  serviceFormSchema,
  type ServiceFormInput,
} from "@/lib/validations/service";

type ServiceFormProps = {
  action: (
    state: FormActionState,
    formData: FormData,
  ) => Promise<FormActionState>;
  defaultValues: ServiceFormInput;
  hiddenFields?: Record<string, string>;
  showReason?: boolean;
  submitLabel: string;
};

const FIELD_NAMES = [
  "name",
  "description",
  "category",
  "pricing_type",
  "current_price",
  "minimum_quantity",
  "estimated_duration_hours",
  "reason",
] as const;

export function ServiceForm({
  action,
  defaultValues,
  hiddenFields = {},
  showReason = false,
  submitLabel,
}: ServiceFormProps) {
  const [state, formAction, isPending] = useActionState(
    action,
    initialFormState,
  );
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<ServiceFormInput>({
    resolver: zodResolver(serviceFormSchema),
    defaultValues,
  });
  const pricingType = useWatch({ control, name: "pricing_type" });

  useEffect(() => {
    if (state.status !== "error" || !state.fieldErrors) return;
    for (const field of FIELD_NAMES) {
      const message = state.fieldErrors[field]?.[0];
      if (message) {
        setError(field, { type: "server", message });
      }
    }
  }, [state, setError]);

  function onSubmit(values: ServiceFormInput) {
    const formData = new FormData();
    for (const [key, value] of Object.entries(hiddenFields)) {
      formData.set(key, value);
    }
    for (const key of FIELD_NAMES) {
      formData.set(key, values[key] ?? "");
    }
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
        <Label htmlFor="name">Nama layanan</Label>
        <Input
          id="name"
          placeholder="cth. Cuci Kering Setrika"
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
          <Label htmlFor="category">Kategori</Label>
          <Input
            id="category"
            placeholder="cth. Kiloan"
            aria-invalid={Boolean(errors.category)}
            aria-describedby={errors.category ? "category-error" : undefined}
            {...register("category")}
          />
          {errors.category ? (
            <p id="category-error" role="alert" className="text-sm text-danger">
              {errors.category.message}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="pricing_type">Tipe harga</Label>
          <Select
            id="pricing_type"
            aria-invalid={Boolean(errors.pricing_type)}
            aria-describedby={
              errors.pricing_type ? "pricing-type-error" : "pricing-type-help"
            }
            {...register("pricing_type")}
          >
            {PRICING_TYPES.map((type) => (
              <option key={type} value={type}>
                {PRICING_TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
          {errors.pricing_type ? (
            <p
              id="pricing-type-error"
              role="alert"
              className="text-sm text-danger"
            >
              {errors.pricing_type.message}
            </p>
          ) : (
            <p id="pricing-type-help" className="text-xs text-muted-foreground">
              {pricingType === "PER_KG"
                ? "Harga per kilogram; jumlah item mengikuti berat pesanan."
                : pricingType === "PER_ITEM"
                  ? "Harga per item atau pcs."
                  : "Harga tetap untuk satu pesanan."}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="current_price">Harga (Rp)</Label>
          <Input
            id="current_price"
            inputMode="numeric"
            placeholder="cth. 8000"
            aria-invalid={Boolean(errors.current_price)}
            aria-describedby={
              errors.current_price ? "current-price-error" : undefined
            }
            {...register("current_price")}
          />
          {errors.current_price ? (
            <p
              id="current-price-error"
              role="alert"
              className="text-sm text-danger"
            >
              {errors.current_price.message}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="minimum_quantity">Minimum quantity</Label>
          <Input
            id="minimum_quantity"
            inputMode="decimal"
            placeholder="cth. 0"
            aria-invalid={Boolean(errors.minimum_quantity)}
            aria-describedby={
              errors.minimum_quantity
                ? "minimum-quantity-error"
                : "minimum-quantity-help"
            }
            {...register("minimum_quantity")}
          />
          {errors.minimum_quantity ? (
            <p
              id="minimum-quantity-error"
              role="alert"
              className="text-sm text-danger"
            >
              {errors.minimum_quantity.message}
            </p>
          ) : (
            <p
              id="minimum-quantity-help"
              className="text-xs text-muted-foreground"
            >
              Isi 0 bila tidak ada minimum. Satuan kg atau pcs mengikuti tipe
              harga.
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="estimated_duration_hours">Estimasi (jam)</Label>
          <Input
            id="estimated_duration_hours"
            inputMode="numeric"
            placeholder="cth. 48"
            aria-invalid={Boolean(errors.estimated_duration_hours)}
            aria-describedby={
              errors.estimated_duration_hours
                ? "estimated-duration-error"
                : undefined
            }
            {...register("estimated_duration_hours")}
          />
          {errors.estimated_duration_hours ? (
            <p
              id="estimated-duration-error"
              role="alert"
              className="text-sm text-danger"
            >
              {errors.estimated_duration_hours.message}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Deskripsi</Label>
        <Textarea
          id="description"
          placeholder="cth. Cuci bersih, keringkan, dan setrika rapi."
          aria-invalid={Boolean(errors.description)}
          aria-describedby={
            errors.description ? "description-error" : undefined
          }
          {...register("description")}
        />
        {errors.description ? (
          <p
            id="description-error"
            role="alert"
            className="text-sm text-danger"
          >
            {errors.description.message}
          </p>
        ) : null}
      </div>

      {showReason ? (
        <div className="space-y-2">
          <Label htmlFor="reason">Alasan perubahan harga</Label>
          <Textarea
            id="reason"
            placeholder="cth. Penyesuaian harga deterjen"
            aria-invalid={Boolean(errors.reason)}
            aria-describedby={
              errors.reason ? "reason-error" : "reason-help"
            }
            {...register("reason")}
          />
          {errors.reason ? (
            <p id="reason-error" role="alert" className="text-sm text-danger">
              {errors.reason.message}
            </p>
          ) : (
            <p id="reason-help" className="text-xs text-muted-foreground">
              Opsional. Perubahan harga selalu dicatat di riwayat harga dan
              tidak mengubah pesanan lama.
            </p>
          )}
        </div>
      ) : null}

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
