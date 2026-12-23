"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveInventoryCategoryAction } from "@/features/inventory/actions";
import { initialFormState } from "@/features/shared/form-state";

export function CategoryForm() {
  const [state, formAction, isPending] = useActionState(
    saveInventoryCategoryAction,
    initialFormState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="category_name">Nama kategori</Label>
        <Input
          id="category_name"
          name="name"
          placeholder="cth. Bahan Kimia"
          required
          maxLength={120}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="category_description">Deskripsi (opsional)</Label>
        <Textarea
          id="category_description"
          name="description"
          maxLength={300}
        />
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Plus aria-hidden="true" />
        )}
        {isPending ? "Menyimpan..." : "Tambah kategori"}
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
