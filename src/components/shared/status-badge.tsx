import { Badge } from "@/components/ui/badge";
import {
  EXPENSE_STATUS_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PRICING_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
  type ExpenseStatus,
  type OrderStatus,
  type PaymentStatus,
  type PricingType,
  type VerificationStatus,
} from "@/lib/domain/constants";
import { cn } from "@/lib/utils/cn";

type BadgeVariant = "default" | "secondary" | "outline" | "success" | "warning" | "danger" | "info";

const ORDER_STATUS_VARIANT: Record<OrderStatus, BadgeVariant> = {
  RECEIVED: "info",
  SORTING: "secondary",
  WASHING: "info",
  DRYING: "warning",
  IRONING: "warning",
  QUALITY_CONTROL: "secondary",
  PACKAGING: "secondary",
  READY_FOR_PICKUP: "success",
  COMPLETED: "success",
  CANCELLED: "danger",
};

const PAYMENT_STATUS_VARIANT: Record<PaymentStatus, BadgeVariant> = {
  UNPAID: "danger",
  PARTIAL: "warning",
  PAID: "success",
  REFUNDED: "secondary",
};

export function OrderStatusBadge({
  status,
  className,
}: {
  status: OrderStatus;
  className?: string;
}) {
  return (
    <Badge variant={ORDER_STATUS_VARIANT[status]} className={className}>
      {ORDER_STATUS_LABELS[status]}
    </Badge>
  );
}

export function PaymentStatusBadge({
  status,
  className,
}: {
  status: PaymentStatus;
  className?: string;
}) {
  return (
    <Badge variant={PAYMENT_STATUS_VARIANT[status]} className={className}>
      {PAYMENT_STATUS_LABELS[status]}
    </Badge>
  );
}

export function ActiveStatusBadge({ active }: { active: boolean }) {
  return (
    <Badge variant={active ? "success" : "secondary"}>
      {active ? "Aktif" : "Nonaktif"}
    </Badge>
  );
}

export function PricingTypeBadge({ type }: { type: PricingType }) {
  return (
    <Badge variant="outline" className={cn("font-medium")}>
      {PRICING_TYPE_LABELS[type]}
    </Badge>
  );
}

export function VerificationStatusBadge({
  status,
}: {
  status: VerificationStatus;
}) {
  const variant: BadgeVariant =
    status === "VERIFIED"
      ? "success"
      : status === "PENDING"
        ? "warning"
        : "danger";
  return <Badge variant={variant}>{VERIFICATION_STATUS_LABELS[status]}</Badge>;
}

export function ExpenseStatusBadge({ status }: { status: ExpenseStatus }) {
  return (
    <Badge variant={status === "ACTIVE" ? "success" : "secondary"}>
      {EXPENSE_STATUS_LABELS[status]}
    </Badge>
  );
}
