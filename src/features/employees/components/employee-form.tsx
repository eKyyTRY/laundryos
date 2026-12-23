"use client";

import { LoaderCircle, Save } from "lucide-react";
import { useActionState } from "react";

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
  EMPLOYMENT_STATUSES,
  EMPLOYMENT_STATUS_LABELS,
  ROLE_LABELS,
  type EmploymentStatus,
} from "@/lib/domain/constants";

type EmployeeFormProps = {
  action: (
    state: FormActionState,
    formData: FormData,
  ) => Promise<FormActionState>;
  mode: "create" | "edit";
  roles: Array<{ id: string; name: string }>;
  defaultValues?: {
    id: string;
    full_name: string;
    email: string;
    phone: string;
    role_id: string;
    employment_status: EmploymentStatus;
  };
};

function FieldError({
  id,
  message,
}: {
  id: string;
  message?: string;
}) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-danger">
      {message}
    </p>
  );
}

export function EmployeeForm({
  action,
  mode,
  roles,
  defaultValues,
}: EmployeeFormProps) {
  const [state, formAction, isPending] = useActionState(
    action,
    initialFormState,
  );
  const fieldErrors = state.fieldErrors ?? {};
  const isEdit = mode === "edit" && defaultValues;

  return (
    <form action={formAction} className="space-y-5">
      {isEdit ? (
        <input type="hidden" name="id" value={defaultValues.id} />
      ) : null}

      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="full_name">Nama lengkap</Label>
        <Input
          id="full_name"
          name="full_name"
          autoComplete="name"
          placeholder="cth. Siti Aminah"
          required
          minLength={2}
          maxLength={120}
          defaultValue={defaultValues?.full_name ?? ""}
          aria-invalid={Boolean(fieldErrors.full_name)}
          aria-describedby={
            fieldErrors.full_name ? "full_name-error" : undefined
          }
        />
        <FieldError
          id="full_name-error"
          message={fieldErrors.full_name?.[0]}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        {isEdit ? (
          <>
            <Input id="email" value={defaultValues.email} disabled readOnly />
            <p className="text-xs text-muted-foreground">
              Email login tidak dapat diubah dari halaman ini.
            </p>
          </>
        ) : (
          <>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="cth. siti@laundry.id"
              required
              maxLength={254}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={
                fieldErrors.email ? "email-error" : "email-help"
              }
            />
            {fieldErrors.email?.[0] ? (
              <FieldError id="email-error" message={fieldErrors.email[0]} />
            ) : (
              <p id="email-help" className="text-xs text-muted-foreground">
                Karyawan akan menerima tautan untuk menetapkan password sendiri.
              </p>
            )}
          </>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="phone">Nomor telepon (opsional)</Label>
        <Input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={30}
          placeholder="cth. 081234567890"
          defaultValue={defaultValues?.phone ?? ""}
          aria-invalid={Boolean(fieldErrors.phone)}
          aria-describedby={fieldErrors.phone ? "phone-error" : undefined}
        />
        <FieldError id="phone-error" message={fieldErrors.phone?.[0]} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="role_id">Role</Label>
          <Select
            id="role_id"
            name="role_id"
            required
            defaultValue={defaultValues?.role_id ?? ""}
            aria-invalid={Boolean(fieldErrors.role_id)}
          >
            <option value="" disabled>
              Pilih role
            </option>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {ROLE_LABELS[role.name] ?? role.name}
              </option>
            ))}
          </Select>
          <FieldError id="role_id-error" message={fieldErrors.role_id?.[0]} />
        </div>

        {isEdit ? (
          <div className="space-y-2">
            <Label htmlFor="employment_status">Status kepegawaian</Label>
            <Select
              id="employment_status"
              name="employment_status"
              defaultValue={defaultValues.employment_status}
              aria-invalid={Boolean(fieldErrors.employment_status)}
            >
              {EMPLOYMENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {EMPLOYMENT_STATUS_LABELS[status]}
                </option>
              ))}
            </Select>
            <FieldError
              id="employment_status-error"
              message={fieldErrors.employment_status?.[0]}
            />
          </div>
        ) : null}
      </div>

      {isEdit ? (
        <div className="space-y-2">
          <Label htmlFor="reason">Alasan perubahan (opsional)</Label>
          <Textarea
            id="reason"
            name="reason"
            maxLength={500}
            placeholder="cth. Rotasi shift atau perubahan tanggung jawab"
            aria-invalid={Boolean(fieldErrors.reason)}
          />
          <FieldError id="reason-error" message={fieldErrors.reason?.[0]} />
        </div>
      ) : null}

      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Save aria-hidden="true" />
        )}
        {isPending
          ? "Menyimpan..."
          : isEdit
            ? "Simpan perubahan"
            : "Buat karyawan"}
      </Button>
    </form>
  );
}
