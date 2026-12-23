import { randomUUID } from "node:crypto";

import { ArrowLeft, Shirt, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { createOrderAction } from "@/features/orders/actions";
import { OrderForm } from "@/features/orders/components/order-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { toJakartaDateInput } from "@/lib/utils/date";
import { listActiveCustomers } from "@/services/customer.service";
import { listActiveServices } from "@/services/service-catalog.service";

export const metadata: Metadata = {
  title: "Buat pesanan",
};

export default async function NewOrderPage() {
  const context = await requirePagePermission("orders.create");
  const [customers, services] = await Promise.all([
    listActiveCustomers(context),
    listActiveServices(context),
  ]);

  const canCreateCustomer = context.permissions.has("customers.manage");
  const canManageServices = context.permissions.has("services.manage");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Buat pesanan"
        description="Pilih pelanggan, tambahkan layanan, lalu periksa ringkasan total sebelum menyimpan."
        actions={
          <Button asChild variant="outline">
            <Link href="/orders">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      {customers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Belum ada pelanggan aktif"
          description="Pesanan membutuhkan pelanggan. Tambahkan pelanggan terlebih dahulu."
          action={
            canCreateCustomer ? (
              <Button asChild>
                <Link href="/customers/new">Tambah pelanggan</Link>
              </Button>
            ) : null
          }
        />
      ) : services.length === 0 ? (
        <EmptyState
          icon={Shirt}
          title="Belum ada layanan aktif"
          description="Pesanan membutuhkan minimal satu layanan aktif."
          action={
            canManageServices ? (
              <Button asChild>
                <Link href="/services/new">Tambah layanan</Link>
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="max-w-3xl">
          <OrderForm
            mode="create"
            action={createOrderAction}
            customers={customers.map((customer) => ({
              id: customer.id,
              name: customer.name,
              phone: customer.phone,
            }))}
            services={services.map((service) => ({
              id: service.id,
              name: service.name,
              pricing_type: service.pricing_type,
              current_price: service.current_price,
              minimum_quantity: service.minimum_quantity,
              is_active: service.is_active,
            }))}
            defaultValues={{
              customer_id: "",
              order_date: toJakartaDateInput(new Date()),
              due_date: "",
              estimated_weight: "",
              actual_weight: "",
              discount: "0",
              additional_charges: "0",
              notes: "",
              internal_notes: "",
              reason: "",
              items: [{ service_id: "", quantity: "1", notes: "" }],
            }}
            hiddenFields={{ idempotency_key: randomUUID() }}
            canViewFinancials={context.permissions.has("payments.view")}
            canViewInternalNotes={
              context.permissions.has("orders.update") ||
              context.permissions.has("orders.correct")
            }
            canCreateCustomer={canCreateCustomer}
            submitLabel="Buat pesanan"
          />
        </div>
      )}
    </div>
  );
}
