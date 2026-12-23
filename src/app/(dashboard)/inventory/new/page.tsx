import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { InventoryItemForm } from "@/features/inventory/components/inventory-item-form";
import { requirePagePermission } from "@/lib/auth/guards";
import {
  listInventoryCategories,
  listSuppliers,
} from "@/services/inventory.service";

export const metadata: Metadata = {
  title: "Tambah item inventaris",
};

export default async function NewInventoryItemPage() {
  const context = await requirePagePermission("inventory.manage");
  const [categories, suppliers] = await Promise.all([
    listInventoryCategories(context),
    listSuppliers(context),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tambah item inventaris"
        description="Stok awal item baru adalah 0; catat stok masuk melalui transaksi."
        actions={
          <Button asChild variant="outline">
            <Link href="/inventory">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Data item</CardTitle>
          <CardDescription>
            Stok dan harga rata-rata hanya berubah melalui transaksi stok.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <InventoryItemForm categories={categories} suppliers={suppliers} />
        </CardContent>
      </Card>
    </div>
  );
}
