import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { updateOrderAction } from "@/features/orders/actions";
import { OrderForm } from "@/features/orders/components/order-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { toJakartaDateInput } from "@/lib/utils/date";
import { handlePageNotFound } from "@/lib/utils/page-error";
import { listActiveCustomers } from "@/services/customer.service";
import { getOrder } from "@/services/order.service";
import { listActiveServices } from "@/services/service-catalog.service";

export const metadata: Metadata = {
  title: "Edit pesanan",
};

type EditOrderPageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditOrderPage({ params }: EditOrderPageProps) {
  const { id } = await params;
  const context = await requirePagePermission("orders.view");
  const order = await getOrder(id, context).catch((error) =>
    handlePageNotFound(error),
  );

  if (order.order_status === "CANCELLED") {
    redirect(`/orders/${order.id}`);
  }

  const requiredPermission =
    order.order_status === "RECEIVED" ? "orders.update" : "orders.correct";
  if (!context.permissions.has(requiredPermission)) {
    forbidden();
  }

  const [activeCustomers, activeServices] = await Promise.all([
    listActiveCustomers(context),
    listActiveServices(context),
  ]);

  const customerOptions = activeCustomers.map((customer) => ({
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
  }));
  if (!customerOptions.some((customer) => customer.id === order.customer_id)) {
    customerOptions.unshift({
      id: order.customer_id,
      name: `${order.customer_name} (nonaktif)`,
      phone: order.customer_phone,
    });
  }

  const serviceOptions = activeServices.map((service) => ({
    id: service.id,
    name: service.name,
    pricing_type: service.pricing_type,
    current_price: service.current_price,
    minimum_quantity: service.minimum_quantity,
    is_active: service.is_active,
  }));
  for (const item of order.items) {
    if (!item.service_id) continue;
    if (serviceOptions.some((service) => service.id === item.service_id)) {
      continue;
    }
    serviceOptions.push({
      id: item.service_id,
      name: `${item.service_name_snapshot} (nonaktif)`,
      pricing_type: item.pricing_type_snapshot,
      current_price: item.unit_price_snapshot ?? 0,
      minimum_quantity: 0,
      is_active: false,
    });
  }

  const reasonRequired = order.order_status !== "RECEIVED";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit pesanan ${order.order_number}`}
        description={
          reasonRequired
            ? "Pesanan sudah diproses. Koreksi memerlukan alasan dan tercatat di audit log."
            : "Pesanan masih berstatus diterima sehingga masih dapat diperbarui."
        }
        actions={
          <Button asChild variant="outline">
            <Link href={`/orders/${order.id}`}>
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      <div className="max-w-3xl">
        <OrderForm
          mode="edit"
          action={updateOrderAction}
          hiddenFields={{ id: order.id }}
          customers={customerOptions}
          services={serviceOptions}
          defaultValues={{
            customer_id: order.customer_id,
            order_date: toJakartaDateInput(order.order_date),
            due_date: order.due_date
              ? toJakartaDateInput(order.due_date)
              : "",
            estimated_weight:
              order.estimated_weight !== null
                ? String(order.estimated_weight)
                : "",
            actual_weight:
              order.actual_weight !== null ? String(order.actual_weight) : "",
            discount: String(order.discount ?? 0),
            additional_charges: String(order.additional_charges ?? 0),
            notes: order.notes ?? "",
            internal_notes: order.internal_notes ?? "",
            reason: "",
            items: order.items.map((item) => ({
              service_id: item.service_id ?? "",
              quantity: String(item.quantity),
              notes: item.notes ?? "",
            })),
          }}
          canViewFinancials={context.permissions.has("payments.view")}
          canViewInternalNotes={
            context.permissions.has("orders.update") ||
            context.permissions.has("orders.correct")
          }
          showReason
          reasonRequired={reasonRequired}
          submitLabel="Simpan perubahan"
        />
      </div>
    </div>
  );
}
