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
import { handlePageNotFound } from "@/lib/utils/page-error";
import {
  getInventoryItem,
  listInventoryCategories,
  listSuppliers,
} from "@/services/inventory.service";

export const metadata: Metadata = {
  title: "Edit item inventaris",
};

type EditInventoryItemPageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditInventoryItemPage({
  params,
}: EditInventoryItemPageProps) {
  const { id } = await params;
  const context = await requirePagePermission("inventory.manage");
  const [item, categories, suppliers] = await Promise.all([
    getInventoryItem(id, context).catch((error) => handlePageNotFound(error)),
    listInventoryCategories(context),
    listSuppliers(context),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Edit item inventaris"
        description="Stok dan harga rata-rata tidak dapat diubah dari form ini."
        actions={
          <Button asChild variant="outline">
            <Link href={`/inventory/${item.id}`}>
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
            Perubahan master item tercatat di audit log.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <InventoryItemForm
            categories={categories}
            suppliers={suppliers}
            item={item}
          />
        </CardContent>
      </Card>
    </div>
  );
}
