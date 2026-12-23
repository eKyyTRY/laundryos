"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveSupplierAction } from "@/features/inventory/actions";
import { initialFormState } from "@/features/shared/form-state";

export function SupplierForm() {
  const [state, formAction, isPending] = useActionState(
    saveSupplierAction,
    initialFormState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="supplier_name">Nama supplier</Label>
        <Input
          id="supplier_name"
          name="name"
          placeholder="cth. CV Sumber Bersih"
          required
          maxLength={120}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="supplier_phone">Telepon (opsional)</Label>
        <Input id="supplier_phone" name="phone" maxLength={30} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="supplier_address">Alamat (opsional)</Label>
        <Textarea id="supplier_address" name="address" maxLength={300} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="supplier_notes">Catatan (opsional)</Label>
        <Textarea id="supplier_notes" name="notes" maxLength={500} />
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Plus aria-hidden="true" />
        )}
        {isPending ? "Menyimpan..." : "Tambah supplier"}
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
