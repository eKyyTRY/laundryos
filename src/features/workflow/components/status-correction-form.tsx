"use client";

import { LoaderCircle, Save } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { initialFormState } from "@/features/shared/form-state";
import { correctOrderStatusAction } from "@/features/workflow/actions";
import {
  ORDER_STATUS_LABELS,
  WORKFLOW_STATUSES,
  type WorkflowStatus,
} from "@/lib/domain/constants";

type StatusCorrectionFormProps = {
  orderId: string;
  currentStatus: WorkflowStatus;
};

export function StatusCorrectionForm({
  orderId,
  currentStatus,
}: StatusCorrectionFormProps) {
  const [state, formAction, isPending] = useActionState(
    correctOrderStatusAction,
    initialFormState,
  );
  const options = WORKFLOW_STATUSES.filter(
    (status) => status !== currentStatus,
  );

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={orderId} />
      <div className="space-y-2">
        <Label htmlFor="correct-new-status">Status tujuan</Label>
        <Select id="correct-new-status" name="new_status" required>
          <option value="">Pilih status</option>
          {options.map((status) => (
            <option key={status} value={status}>
              {ORDER_STATUS_LABELS[status]}
            </option>
          ))}
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="correct-reason">Alasan koreksi</Label>
        <Textarea
          id="correct-reason"
          name="reason"
          required
          placeholder="cth. Salah menandai status selesai"
          aria-invalid={Boolean(state.fieldErrors?.reason)}
        />
        {state.fieldErrors?.reason?.[0] ? (
          <p role="alert" className="text-sm text-danger">
            {state.fieldErrors.reason[0]}
          </p>
        ) : null}
      </div>
      <Button type="submit" variant="outline" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Save aria-hidden="true" />
        )}
        {isPending ? "Menyimpan..." : "Simpan koreksi status"}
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
