import { ArrowLeft, Truck } from "lucide-react";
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
import { SupplierForm } from "@/features/inventory/components/supplier-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { formatPhoneForDisplay } from "@/lib/utils/phone";
import { listSuppliers } from "@/services/inventory.service";

export const metadata: Metadata = {
  title: "Supplier",
};

export default async function SuppliersPage() {
  const context = await requirePagePermission("inventory.view");
  const suppliers = await listSuppliers(context);
  const canManage = context.permissions.has("inventory.manage");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Supplier"
        description="Daftar pemasok bahan laundry yang terkait item inventaris."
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
          {suppliers.length === 0 ? (
            <EmptyState
              icon={Truck}
              title="Belum ada supplier"
              description="Tambahkan supplier agar dapat dikaitkan dengan item inventaris."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Telepon</TableHead>
                  <TableHead>Alamat</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {suppliers.map((supplier) => (
                  <TableRow key={supplier.id}>
                    <TableCell className="font-medium">
                      {supplier.name}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatPhoneForDisplay(supplier.phone)}
                    </TableCell>
                    <TableCell className="max-w-xs truncate text-muted-foreground">
                      {supplier.address ?? "—"}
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
              <CardTitle>Tambah supplier</CardTitle>
              <CardDescription>
                Data kontak supplier bersifat opsional.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SupplierForm />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
