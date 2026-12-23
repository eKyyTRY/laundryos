"use client";

import { LoaderCircle } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, type buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  initialFormState,
  type FormActionState,
} from "@/features/shared/form-state";
import type { VariantProps } from "class-variance-authority";

type ReasonActionFormProps = {
  action: (
    state: FormActionState,
    formData: FormData,
  ) => Promise<FormActionState>;
  hiddenFields?: Record<string, string>;
  fieldName?: string;
  fieldLabel: string;
  placeholder?: string;
  helperText?: string;
  required?: boolean;
  label: string;
  pendingLabel?: string;
  variant?: VariantProps<typeof buttonVariants>["variant"];
  size?: VariantProps<typeof buttonVariants>["size"];
  confirmMessage?: string;
  className?: string;
};

export function ReasonActionForm({
  action,
  hiddenFields = {},
  fieldName = "reason",
  fieldLabel,
  placeholder,
  helperText,
  required = false,
  label,
  pendingLabel = "Memproses...",
  variant = "outline",
  size = "sm",
  confirmMessage,
  className,
}: ReasonActionFormProps) {
  const [state, formAction, isPending] = useActionState(
    action,
    initialFormState,
  );
  const fieldId = `${fieldName}-${Object.values(hiddenFields).join("-") || "form"}`;
  const fieldError = state.fieldErrors?.[fieldName]?.[0];

  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) {
          event.preventDefault();
        }
      }}
    >
      {Object.entries(hiddenFields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="space-y-2">
        <Label htmlFor={fieldId}>{fieldLabel}</Label>
        <Textarea
          id={fieldId}
          name={fieldName}
          placeholder={placeholder}
          required={required}
          aria-invalid={Boolean(fieldError)}
          aria-describedby={
            fieldError
              ? `${fieldId}-error`
              : helperText
                ? `${fieldId}-help`
                : undefined
          }
        />
        {helperText && !fieldError ? (
          <p id={`${fieldId}-help`} className="text-xs text-muted-foreground">
            {helperText}
          </p>
        ) : null}
        {fieldError ? (
          <p
            id={`${fieldId}-error`}
            role="alert"
            className="text-sm text-danger"
          >
            {fieldError}
          </p>
        ) : null}
      </div>
      <Button
        type="submit"
        variant={variant}
        size={size}
        className="mt-3"
        disabled={isPending}
      >
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : null}
        {isPending ? pendingLabel : label}
      </Button>
      {state.status === "error" && state.message ? (
        <Alert variant="destructive" className="mt-3">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert variant="success" className="mt-3">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
    </form>
  );
}
