"use client";

import { LoaderCircle, RotateCcw } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { reversePaymentAction } from "@/features/finance/actions";
import { initialFormState } from "@/features/shared/form-state";

type ReversePaymentFormProps = {
  paymentId: string;
  orderId: string;
  paymentNumber: string;
  maxAmount: number;
  idempotencyKey: string;
};

export function ReversePaymentForm({
  paymentId,
  orderId,
  paymentNumber,
  maxAmount,
  idempotencyKey,
}: ReversePaymentFormProps) {
  const [state, formAction, isPending] = useActionState(
    reversePaymentAction,
    initialFormState,
  );

  return (
    <form
      action={formAction}
      className="space-y-3"
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Reversal pembayaran ${paymentNumber}? Tindakan ini tercatat di audit log.`,
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={paymentId} />
      <input type="hidden" name="order_id" value={orderId} />
      <input type="hidden" name="idempotency_key" value={idempotencyKey} />
      <div className="space-y-2">
        <Label htmlFor={`reverse-amount-${paymentId}`}>Nominal reversal (Rp)</Label>
        <Input
          id={`reverse-amount-${paymentId}`}
          name="amount"
          type="number"
          inputMode="numeric"
          min={1}
          max={maxAmount}
          defaultValue={maxAmount}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`reverse-reason-${paymentId}`}>Alasan reversal</Label>
        <Textarea
          id={`reverse-reason-${paymentId}`}
          name="reason"
          placeholder="cth. Pembayaran ganda"
          required
          maxLength={500}
        />
      </div>
      <Button type="submit" variant="outline" size="sm" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <RotateCcw aria-hidden="true" />
        )}
        {isPending ? "Memproses..." : "Catat reversal"}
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
