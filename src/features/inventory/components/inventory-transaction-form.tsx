"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useActionState, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { recordInventoryTransactionAction } from "@/features/inventory/actions";
import { initialFormState } from "@/features/shared/form-state";
import {
  INVENTORY_TRANSACTION_LABELS,
  INVENTORY_TRANSACTION_TYPES,
  type InventoryTransactionType,
} from "@/lib/domain/constants";
import { formatCurrency } from "@/lib/utils/format";

type InventoryTransactionFormProps = {
  itemId: string;
  unit: string;
  averagePurchasePrice: number;
};

const DIRECTION_HINT: Record<InventoryTransactionType, string> = {
  STOCK_IN: "Menambah stok. Jika biaya satuan diisi, harga rata-rata diperbarui.",
  STOCK_OUT: "Mengurangi stok.",
  ADJUSTMENT:
    "Menambah atau mengurangi stok. Gunakan angka negatif untuk mengurangi dan wajib mengisi catatan alasan.",
  PURCHASE:
    "Menambah stok dari pembelian. Biaya satuan wajib dan memperbarui harga rata-rata.",
  USAGE:
    "Mengurangi stok untuk pemakaian. Biaya satuan default memakai harga rata-rata.",
  WASTE:
    "Mengurangi stok karena rusak/terbuang. Biaya satuan default memakai harga rata-rata.",
};

export function InventoryTransactionForm({
  itemId,
  unit,
  averagePurchasePrice,
}: InventoryTransactionFormProps) {
  const [state, formAction, isPending] = useActionState(
    recordInventoryTransactionAction,
    initialFormState,
  );
  const [type, setType] = useState<InventoryTransactionType>("STOCK_IN");

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="item_id" value={itemId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="transaction_type">Tipe transaksi</Label>
          <Select
            id="transaction_type"
            name="transaction_type"
            value={type}
            onChange={(event) =>
              setType(event.target.value as InventoryTransactionType)
            }
          >
            {INVENTORY_TRANSACTION_TYPES.map((value) => (
              <option key={value} value={value}>
                {INVENTORY_TRANSACTION_LABELS[value]}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="transaction_quantity">Jumlah ({unit})</Label>
          <Input
            id="transaction_quantity"
            name="quantity"
            type="number"
            inputMode="decimal"
            step="0.01"
            min={type === "ADJUSTMENT" ? undefined : 0.01}
            placeholder={type === "ADJUSTMENT" ? "boleh negatif" : "0"}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="transaction_unit_cost">Biaya satuan (Rp, opsional)</Label>
          <Input
            id="transaction_unit_cost"
            name="unit_cost"
            type="number"
            inputMode="numeric"
            min={0}
            placeholder={`Rata-rata saat ini ${formatCurrency(averagePurchasePrice)}`}
            required={type === "PURCHASE"}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="transaction_reference_type">Referensi</Label>
          <Select id="transaction_reference_type" name="reference_type" defaultValue="">
            <option value="">Tanpa referensi</option>
            <option value="order">Pesanan</option>
          </Select>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="transaction_reference_id">ID pesanan (jika referensi pesanan)</Label>
          <Input
            id="transaction_reference_id"
            name="reference_id"
            placeholder="UUID pesanan"
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{DIRECTION_HINT[type]}</p>
      <div className="space-y-2">
        <Label htmlFor="transaction_notes">Catatan</Label>
        <Textarea
          id="transaction_notes"
          name="notes"
          placeholder="Wajib untuk penyesuaian stok"
          maxLength={500}
        />
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Plus aria-hidden="true" />
        )}
        {isPending ? "Menyimpan..." : "Catat transaksi"}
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
