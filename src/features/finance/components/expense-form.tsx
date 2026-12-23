"use client";

import { LoaderCircle, Save } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveExpenseAction } from "@/features/finance/actions";
import { initialFormState } from "@/features/shared/form-state";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/domain/constants";
import type { ExpenseCategoryDTO, ExpenseDTO } from "@/services/expense.service";

type ExpenseFormProps = {
  categories: ExpenseCategoryDTO[];
  expense?: ExpenseDTO;
  idempotencyKey?: string;
  defaultDate: string;
};

export function ExpenseForm({
  categories,
  expense,
  idempotencyKey,
  defaultDate,
}: ExpenseFormProps) {
  const [state, formAction, isPending] = useActionState(
    saveExpenseAction,
    initialFormState,
  );

  return (
    <form action={formAction} className="space-y-4">
      {expense ? <input type="hidden" name="id" value={expense.id} /> : null}
      {!expense && idempotencyKey ? (
        <input type="hidden" name="idempotency_key" value={idempotencyKey} />
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="expense_category">Kategori</Label>
          <Select
            id="expense_category"
            name="category_id"
            defaultValue={expense?.category_id ?? ""}
            required
          >
            <option value="">Pilih kategori</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="expense_date">Tanggal pengeluaran</Label>
          <Input
            id="expense_date"
            name="expense_date"
            type="date"
            defaultValue={expense?.expense_date ?? defaultDate}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="expense_amount">Nominal (Rp)</Label>
          <Input
            id="expense_amount"
            name="amount"
            type="number"
            inputMode="numeric"
            min={1}
            defaultValue={expense?.amount ?? ""}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="expense_method">Metode pembayaran (opsional)</Label>
          <Select
            id="expense_method"
            name="payment_method"
            defaultValue={expense?.payment_method ?? ""}
          >
            <option value="">Tidak dicatat</option>
            {PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {PAYMENT_METHOD_LABELS[method]}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="expense_description">Deskripsi</Label>
        <Textarea
          id="expense_description"
          name="description"
          defaultValue={expense?.description ?? ""}
          placeholder="cth. Tagihan listrik bulan ini"
          required
          maxLength={500}
        />
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Save aria-hidden="true" />
        )}
        {isPending ? "Menyimpan..." : "Simpan pengeluaran"}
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
