"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  CircleAlert,
  LoaderCircle,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect } from "react";
import {
  useFieldArray,
  useForm,
  useWatch,
  type FieldPath,
} from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  initialFormState,
  type FormActionState,
} from "@/features/shared/form-state";
import {
  PRICING_TYPE_LABELS,
  type PricingType,
} from "@/lib/domain/constants";
import { calculateItemSubtotal, calculateOrderTotals } from "@/lib/pricing/calculate";
import { formatCurrency } from "@/lib/utils/format";
import {
  orderFormSchema,
  type OrderFormInput,
} from "@/lib/validations/order";

export type OrderFormCustomerOption = {
  id: string;
  name: string;
  phone: string | null;
};

export type OrderFormServiceOption = {
  id: string;
  name: string;
  pricing_type: PricingType;
  current_price: number;
  minimum_quantity: number;
  is_active: boolean;
};

type OrderFormProps = {
  mode: "create" | "edit";
  action: (
    state: FormActionState,
    formData: FormData,
  ) => Promise<FormActionState>;
  customers: OrderFormCustomerOption[];
  services: OrderFormServiceOption[];
  defaultValues: OrderFormInput;
  hiddenFields?: Record<string, string>;
  canViewFinancials: boolean;
  canViewInternalNotes: boolean;
  canCreateCustomer?: boolean;
  showReason?: boolean;
  reasonRequired?: boolean;
  submitLabel: string;
};

function parseDecimal(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  return Number(trimmed);
}

function unitLabel(pricingType: PricingType): string {
  if (pricingType === "PER_KG") return "/kg";
  if (pricingType === "PER_ITEM") return "/pcs";
  return "";
}

export function OrderForm({
  mode,
  action,
  customers,
  services,
  defaultValues,
  hiddenFields = {},
  canViewFinancials,
  canViewInternalNotes,
  canCreateCustomer = false,
  showReason = false,
  reasonRequired = false,
  submitLabel,
}: OrderFormProps) {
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
  } = useForm<OrderFormInput>({
    resolver: zodResolver(orderFormSchema),
    defaultValues,
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  const watchedItems = useWatch({ control, name: "items" });
  const actualWeight = useWatch({ control, name: "actual_weight" }) ?? "";
  const estimatedWeight =
    useWatch({ control, name: "estimated_weight" }) ?? "";
  const discount = useWatch({ control, name: "discount" }) ?? "";
  const additionalCharges =
    useWatch({ control, name: "additional_charges" }) ?? "";

  const serviceMap = new Map(services.map((service) => [service.id, service]));
  const weightRaw =
    actualWeight.trim() !== "" ? actualWeight : estimatedWeight;
  const weightNumber = parseDecimal(weightRaw);

  useEffect(() => {
    if (state.status !== "error" || !state.fieldErrors) return;
    for (const [key, messages] of Object.entries(state.fieldErrors)) {
      const message = messages?.[0];
      if (message) {
        setError(key as FieldPath<OrderFormInput>, {
          type: "server",
          message,
        });
      }
    }
  }, [state, setError]);

  let previewSubtotal = 0;
  for (const item of watchedItems ?? []) {
    const service = serviceMap.get(item.service_id);
    if (!service) continue;
    const quantity =
      service.pricing_type === "PER_KG"
        ? weightNumber
        : parseDecimal(item.quantity);
    if (quantity === null || quantity <= 0) continue;
    previewSubtotal += calculateItemSubtotal({
      pricingType: service.pricing_type,
      unitPrice: service.current_price,
      quantity,
    });
  }
  const previewDiscount = /^\d+$/.test(discount.trim())
    ? Number(discount.trim())
    : 0;
  const previewAdditional = /^\d+$/.test(additionalCharges.trim())
    ? Number(additionalCharges.trim())
    : 0;
  const { totalAmount: previewTotal } = calculateOrderTotals({
    subtotal: previewSubtotal,
    discount: previewDiscount,
    additionalCharges: previewAdditional,
  });

  function onSubmit(values: OrderFormInput) {
    const submitWeightRaw =
      values.actual_weight.trim() !== ""
        ? values.actual_weight.trim()
        : values.estimated_weight.trim();
    const submitWeight = parseDecimal(submitWeightRaw);
    let perKgCount = 0;

    const payloadItems = values.items.map((item) => {
      const service = serviceMap.get(item.service_id);
      if (service?.pricing_type === "PER_KG") {
        perKgCount += 1;
        return {
          service_id: item.service_id,
          quantity: submitWeightRaw || item.quantity,
          notes: item.notes,
        };
      }
      return {
        service_id: item.service_id,
        quantity: item.quantity,
        notes: item.notes,
      };
    });

    if (perKgCount > 1) {
      setError("items", {
        type: "validate",
        message: "Maksimal satu item kiloan per pesanan.",
      });
      return;
    }
    if (perKgCount === 1 && (submitWeight === null || submitWeight <= 0)) {
      setError("estimated_weight", {
        type: "validate",
        message: "Isi berat aktual atau estimasi untuk layanan kiloan.",
      });
      return;
    }
    if (reasonRequired && values.reason.trim() === "") {
      setError("reason", {
        type: "validate",
        message: "Alasan koreksi wajib diisi.",
      });
      return;
    }

    const formData = new FormData();
    for (const [key, value] of Object.entries(hiddenFields)) {
      formData.set(key, value);
    }
    formData.set("customer_id", values.customer_id);
    formData.set("order_date", values.order_date);
    formData.set("due_date", values.due_date);
    formData.set("estimated_weight", values.estimated_weight);
    formData.set("actual_weight", values.actual_weight);
    formData.set("discount", values.discount.trim() === "" ? "0" : values.discount);
    formData.set(
      "additional_charges",
      values.additional_charges.trim() === "" ? "0" : values.additional_charges,
    );
    formData.set("notes", values.notes);
    formData.set("internal_notes", values.internal_notes);
    formData.set("reason", values.reason);
    formData.set("items", JSON.stringify(payloadItems));
    formAction(formData);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Pelanggan dan jadwal</CardTitle>
          <CardDescription>
            Pilih pelanggan walk-in dan tentukan jadwal pesanan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="customer_id">Pelanggan</Label>
              {canCreateCustomer && mode === "create" ? (
                <Link
                  href="/customers/new"
                  target="_blank"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Tambah pelanggan baru
                </Link>
              ) : null}
            </div>
            <Select
              id="customer_id"
              aria-invalid={Boolean(errors.customer_id)}
              aria-describedby={
                errors.customer_id ? "customer-id-error" : undefined
              }
              {...register("customer_id")}
            >
              <option value="">Pilih pelanggan</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                  {customer.phone ? ` · ${customer.phone}` : ""}
                </option>
              ))}
            </Select>
            {errors.customer_id ? (
              <p
                id="customer-id-error"
                role="alert"
                className="text-sm text-danger"
              >
                {errors.customer_id.message}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {mode === "create" ? (
              <div className="space-y-2">
                <Label htmlFor="order_date">Tanggal pesanan</Label>
                <Input
                  id="order_date"
                  type="datetime-local"
                  aria-invalid={Boolean(errors.order_date)}
                  aria-describedby={
                    errors.order_date ? "order-date-error" : undefined
                  }
                  {...register("order_date")}
                />
                {errors.order_date ? (
                  <p
                    id="order-date-error"
                    role="alert"
                    className="text-sm text-danger"
                  >
                    {errors.order_date.message}
                  </p>
                ) : null}
              </div>
            ) : (
              <input type="hidden" {...register("order_date")} />
            )}
            <div className="space-y-2">
              <Label htmlFor="due_date">Jatuh tempo</Label>
              <Input
                id="due_date"
                type="datetime-local"
                aria-invalid={Boolean(errors.due_date)}
                aria-describedby={
                  errors.due_date ? "due-date-error" : "due-date-help"
                }
                {...register("due_date")}
              />
              {errors.due_date ? (
                <p
                  id="due-date-error"
                  role="alert"
                  className="text-sm text-danger"
                >
                  {errors.due_date.message}
                </p>
              ) : (
                <p id="due-date-help" className="text-xs text-muted-foreground">
                  Kosongkan untuk mengikuti estimasi default pengaturan.
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Item pesanan</CardTitle>
          <CardDescription>
            Harga dan nama layanan disimpan sebagai snapshot saat pesanan
            dibuat.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {typeof errors.items?.message === "string" ? (
            <Alert variant="destructive">
              <AlertDescription>{errors.items.message}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="estimated_weight">Berat estimasi (kg)</Label>
              <Input
                id="estimated_weight"
                inputMode="decimal"
                placeholder="cth. 3.5"
                aria-invalid={Boolean(errors.estimated_weight)}
                aria-describedby={
                  errors.estimated_weight
                    ? "estimated-weight-error"
                    : "estimated-weight-help"
                }
                {...register("estimated_weight")}
              />
              {errors.estimated_weight ? (
                <p
                  id="estimated-weight-error"
                  role="alert"
                  className="text-sm text-danger"
                >
                  {errors.estimated_weight.message}
                </p>
              ) : (
                <p
                  id="estimated-weight-help"
                  className="text-xs text-muted-foreground"
                >
                  Wajib untuk layanan kiloan.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="actual_weight">Berat aktual (kg)</Label>
              <Input
                id="actual_weight"
                inputMode="decimal"
                placeholder="cth. 3.2"
                aria-invalid={Boolean(errors.actual_weight)}
                aria-describedby={
                  errors.actual_weight
                    ? "actual-weight-error"
                    : "actual-weight-help"
                }
                {...register("actual_weight")}
              />
              {errors.actual_weight ? (
                <p
                  id="actual-weight-error"
                  role="alert"
                  className="text-sm text-danger"
                >
                  {errors.actual_weight.message}
                </p>
              ) : (
                <p
                  id="actual-weight-help"
                  className="text-xs text-muted-foreground"
                >
                  Bila diisi, berat aktual menggantikan berat estimasi.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {fields.map((field, index) => {
              const item = watchedItems?.[index];
              const selectedService = item
                ? serviceMap.get(item.service_id)
                : undefined;
              const isPerKg = selectedService?.pricing_type === "PER_KG";
              const itemError = errors.items?.[index];
              const quantityValue = isPerKg
                ? weightNumber
                : parseDecimal(item?.quantity ?? "");
              const belowMinimum =
                selectedService &&
                selectedService.minimum_quantity > 0 &&
                quantityValue !== null &&
                quantityValue > 0 &&
                quantityValue < selectedService.minimum_quantity;

              return (
                <div
                  key={field.id}
                  className="space-y-3 rounded-lg border border-border bg-surface-subtle/40 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-foreground">
                      Item {index + 1}
                    </p>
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

                  <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
                    <div className="space-y-2">
                      <Label htmlFor={`items.${index}.service_id`}>
                        Layanan
                      </Label>
                      <Select
                        id={`items.${index}.service_id`}
                        aria-invalid={Boolean(itemError?.service_id)}
                        {...register(`items.${index}.service_id`)}
                      >
                        <option value="">Pilih layanan</option>
                        {services.map((service) => (
                          <option key={service.id} value={service.id}>
                            {service.name} ·{" "}
                            {PRICING_TYPE_LABELS[service.pricing_type]} ·{" "}
                            {formatCurrency(service.current_price)}
                            {unitLabel(service.pricing_type)}
                            {service.is_active ? "" : " (nonaktif)"}
                          </option>
                        ))}
                      </Select>
                      {itemError?.service_id ? (
                        <p role="alert" className="text-sm text-danger">
                          {itemError.service_id.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor={`items.${index}.quantity`}>
                        {isPerKg ? "Berat (kg)" : "Jumlah"}
                      </Label>
                      {isPerKg ? (
                        <Input
                          id={`items.${index}.quantity`}
                          value={weightRaw}
                          readOnly
                          className="bg-surface-muted"
                          placeholder="Isi berat dulu"
                        />
                      ) : (
                        <Input
                          id={`items.${index}.quantity`}
                          inputMode="decimal"
                          placeholder="cth. 1"
                          aria-invalid={Boolean(itemError?.quantity)}
                          {...register(`items.${index}.quantity`)}
                        />
                      )}
                      {itemError?.quantity ? (
                        <p role="alert" className="text-sm text-danger">
                          {itemError.quantity.message}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {belowMinimum && selectedService ? (
                    <p className="text-xs text-warning-soft-foreground">
                      Minimum layanan ini{" "}
                      {new Intl.NumberFormat("id-ID", {
                        maximumFractionDigits: 2,
                      }).format(selectedService.minimum_quantity)}{" "}
                      {selectedService.pricing_type === "PER_KG" ? "kg" : "pcs"}.
                    </p>
                  ) : null}

                  <div className="space-y-2">
                    <Label htmlFor={`items.${index}.notes`}>
                      Catatan item (opsional)
                    </Label>
                    <Input
                      id={`items.${index}.notes`}
                      placeholder="cth. Pisahkan pakaian putih"
                      aria-invalid={Boolean(itemError?.notes)}
                      {...register(`items.${index}.notes`)}
                    />
                    {itemError?.notes ? (
                      <p role="alert" className="text-sm text-danger">
                        {itemError.notes.message}
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() =>
              append({ service_id: "", quantity: "1", notes: "" })
            }
            disabled={fields.length >= 50}
          >
            <Plus aria-hidden="true" />
            Tambah item
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Penyesuaian dan catatan</CardTitle>
          <CardDescription>
            Diskon dan biaya tambahan dalam rupiah bulat.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {canViewFinancials ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="discount">Diskon (Rp)</Label>
                <Input
                  id="discount"
                  inputMode="numeric"
                  placeholder="0"
                  aria-invalid={Boolean(errors.discount)}
                  aria-describedby={
                    errors.discount ? "discount-error" : undefined
                  }
                  {...register("discount")}
                />
                {errors.discount ? (
                  <p
                    id="discount-error"
                    role="alert"
                    className="text-sm text-danger"
                  >
                    {errors.discount.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="additional_charges">Biaya tambahan (Rp)</Label>
                <Input
                  id="additional_charges"
                  inputMode="numeric"
                  placeholder="0"
                  aria-invalid={Boolean(errors.additional_charges)}
                  aria-describedby={
                    errors.additional_charges
                      ? "additional-charges-error"
                      : undefined
                  }
                  {...register("additional_charges")}
                />
                {errors.additional_charges ? (
                  <p
                    id="additional-charges-error"
                    role="alert"
                    className="text-sm text-danger"
                  >
                    {errors.additional_charges.message}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="notes">Catatan pesanan</Label>
            <Textarea
              id="notes"
              placeholder="cth. Ambil Sabtu sore"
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

          {canViewInternalNotes ? (
            <div className="space-y-2">
              <Label htmlFor="internal_notes">Catatan internal</Label>
              <Textarea
                id="internal_notes"
                placeholder="Hanya terlihat oleh pengguna berwenang"
                aria-invalid={Boolean(errors.internal_notes)}
                aria-describedby={
                  errors.internal_notes ? "internal-notes-error" : undefined
                }
                {...register("internal_notes")}
              />
              {errors.internal_notes ? (
                <p
                  id="internal-notes-error"
                  role="alert"
                  className="text-sm text-danger"
                >
                  {errors.internal_notes.message}
                </p>
              ) : null}
            </div>
          ) : null}

          {showReason ? (
            <div className="space-y-2">
              <Label htmlFor="reason">
                Alasan koreksi{reasonRequired ? "" : " (opsional)"}
              </Label>
              <Textarea
                id="reason"
                placeholder="cth. Koreksi berat aktual setelah penimbangan ulang"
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
                  {reasonRequired
                    ? "Pesanan yang sudah diproses memerlukan alasan koreksi."
                    : "Opsional saat pesanan masih berstatus diterima."}
                </p>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {canViewFinancials ? (
        <Card>
          <CardHeader>
            <CardTitle>Ringkasan total</CardTitle>
            <CardDescription>
              Perkiraan tampilan. Total final dihitung ulang di server.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="font-medium tabular-nums">
                  {formatCurrency(previewSubtotal)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Diskon</dt>
                <dd className="tabular-nums">
                  − {formatCurrency(previewDiscount)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Biaya tambahan</dt>
                <dd className="tabular-nums">
                  + {formatCurrency(previewAdditional)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatCurrency(previewTotal)}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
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
