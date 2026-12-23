"use client";

import { LoaderCircle } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { VariantProps } from "class-variance-authority";
import type { buttonVariants } from "@/components/ui/button";
import {
  initialFormState,
  type FormActionState,
} from "@/features/shared/form-state";

type ActionFormProps = {
  action: (
    state: FormActionState,
    formData: FormData,
  ) => Promise<FormActionState>;
  hiddenFields?: Record<string, string>;
  label: string;
  pendingLabel?: string;
  variant?: VariantProps<typeof buttonVariants>["variant"];
  size?: VariantProps<typeof buttonVariants>["size"];
  confirmMessage?: string;
  className?: string;
};

export function ActionForm({
  action,
  hiddenFields = {},
  label,
  pendingLabel = "Memproses...",
  variant = "outline",
  size = "sm",
  confirmMessage,
  className,
}: ActionFormProps) {
  const [state, formAction, isPending] = useActionState(
    action,
    initialFormState,
  );

  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(event) => {
        if (
          confirmMessage &&
          !window.confirm(confirmMessage)
        ) {
          event.preventDefault();
        }
      }}
    >
      {Object.entries(hiddenFields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" variant={variant} size={size} disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : null}
        {isPending ? pendingLabel : label}
      </Button>
      {state.status === "error" && state.message ? (
        <Alert variant="destructive" className="mt-2">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert variant="success" className="mt-2">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
    </form>
  );
}
