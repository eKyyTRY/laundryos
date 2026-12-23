"use client";

import { LoaderCircle, Save } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { saveInventoryItemAction } from "@/features/inventory/actions";
import { initialFormState } from "@/features/shared/form-state";
import type {
  InventoryCategoryDTO,
  InventoryItemDTO,
  SupplierDTO,
} from "@/services/inventory.service";

type InventoryItemFormProps = {
  categories: InventoryCategoryDTO[];
  suppliers: SupplierDTO[];
  item?: InventoryItemDTO;
};

export function InventoryItemForm({
  categories,
  suppliers,
  item,
}: InventoryItemFormProps) {
  const [state, formAction, isPending] = useActionState(
    saveInventoryItemAction,
    initialFormState,
  );

  return (
    <form action={formAction} className="space-y-4">
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="item_name">Nama item</Label>
          <Input
            id="item_name"
            name="name"
            defaultValue={item?.name ?? ""}
            placeholder="cth. Detergen Cair"
            required
            maxLength={120}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="item_sku">SKU (opsional)</Label>
          <Input
            id="item_sku"
            name="sku"
            defaultValue={item?.sku ?? ""}
            placeholder="cth. DTR-001"
            maxLength={60}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="item_unit">Satuan</Label>
          <Input
            id="item_unit"
            name="unit"
            defaultValue={item?.unit ?? ""}
            placeholder="cth. liter, kg, pcs"
            required
            maxLength={30}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="item_minimum">Stok minimum</Label>
          <Input
            id="item_minimum"
            name="minimum_stock"
            type="number"
            inputMode="decimal"
            step="0.01"
            min={0}
            defaultValue={item?.minimum_stock ?? 0}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="item_category">Kategori (opsional)</Label>
          <Select
            id="item_category"
            name="category_id"
            defaultValue={item?.category_id ?? ""}
          >
            <option value="">Tanpa kategori</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="item_supplier">Supplier (opsional)</Label>
          <Select
            id="item_supplier"
            name="supplier_id"
            defaultValue={item?.supplier_id ?? ""}
          >
            <option value="">Tanpa supplier</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="item_status">Status</Label>
          <Select
            id="item_status"
            name="is_active"
            defaultValue={item ? String(item.is_active) : "true"}
          >
            <option value="true">Aktif</option>
            <option value="false">Nonaktif</option>
          </Select>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Stok saat ini dan harga rata-rata tidak diubah dari form ini; gunakan
        transaksi stok.
      </p>
      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Save aria-hidden="true" />
        )}
        {isPending ? "Menyimpan..." : "Simpan item"}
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
