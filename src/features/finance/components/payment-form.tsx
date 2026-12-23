"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createPaymentAction } from "@/features/finance/actions";
import { initialFormState } from "@/features/shared/form-state";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/domain/constants";

type PaymentFormProps = {
  orderId: string;
  remaining: number;
  idempotencyKey: string;
};

export function PaymentForm({
  orderId,
  remaining,
  idempotencyKey,
}: PaymentFormProps) {
  const [state, formAction, isPending] = useActionState(
    createPaymentAction,
    initialFormState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="order_id" value={orderId} />
      <input type="hidden" name="idempotency_key" value={idempotencyKey} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="payment_method">Metode pembayaran</Label>
          <Select id="payment_method" name="payment_method" defaultValue="CASH">
            {PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {PAYMENT_METHOD_LABELS[method]}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="payment_amount">Nominal (Rp)</Label>
          <Input
            id="payment_amount"
            name="amount"
            type="number"
            inputMode="numeric"
            min={1}
            max={remaining}
            defaultValue={remaining > 0 ? remaining : undefined}
            required
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="payment_reference">Nomor referensi</Label>
        <Input
          id="payment_reference"
          name="reference_number"
          placeholder="Wajib untuk QRIS atau transfer bank"
          maxLength={100}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="payment_notes">Catatan (opsional)</Label>
        <Textarea
          id="payment_notes"
          name="notes"
          placeholder="cth. Uang muka"
          maxLength={500}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Pembayaran tunai langsung terverifikasi. QRIS dan transfer bank
        menunggu verifikasi sebelum dihitung sebagai pembayaran sah.
      </p>
      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Plus aria-hidden="true" />
        )}
        {isPending ? "Menyimpan..." : "Catat pembayaran"}
      </Button>
      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert variant="success">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
    </form>
  );
}
