import { ArrowLeft, FolderTree } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CategoryForm } from "@/features/inventory/components/category-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { listInventoryCategories } from "@/services/inventory.service";

export const metadata: Metadata = {
  title: "Kategori inventaris",
};

export default async function InventoryCategoriesPage() {
  const context = await requirePagePermission("inventory.view");
  const categories = await listInventoryCategories(context);
  const canManage = context.permissions.has("inventory.manage");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kategori inventaris"
        description="Kelompokkan bahan laundry untuk pencarian dan laporan."
        actions={
          <Button asChild variant="outline">
            <Link href="/inventory">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {categories.length === 0 ? (
            <EmptyState
              icon={FolderTree}
              title="Belum ada kategori"
              description="Tambahkan kategori untuk mengelompokkan item inventaris."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama kategori</TableHead>
                  <TableHead>Deskripsi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((category) => (
                  <TableRow key={category.id}>
                    <TableCell className="font-medium">
                      {category.name}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {category.description ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        {canManage ? (
          <Card>
            <CardHeader>
              <CardTitle>Tambah kategori</CardTitle>
              <CardDescription>
                Nama kategori harus unik.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CategoryForm />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
