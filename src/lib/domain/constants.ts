export const PRICING_TYPES = ["PER_KG", "PER_ITEM", "FIXED"] as const;
export type PricingType = (typeof PRICING_TYPES)[number];

export const ORDER_STATUSES = [
  "RECEIVED",
  "SORTING",
  "WASHING",
  "DRYING",
  "IRONING",
  "QUALITY_CONTROL",
  "PACKAGING",
  "READY_FOR_PICKUP",
  "COMPLETED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const WORKFLOW_STATUSES = [
  "RECEIVED",
  "SORTING",
  "WASHING",
  "DRYING",
  "IRONING",
  "QUALITY_CONTROL",
  "PACKAGING",
  "READY_FOR_PICKUP",
  "COMPLETED",
] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

export const NEXT_ORDER_STATUS: Record<WorkflowStatus, WorkflowStatus | null> = {
  RECEIVED: "SORTING",
  SORTING: "WASHING",
  WASHING: "DRYING",
  DRYING: "IRONING",
  IRONING: "QUALITY_CONTROL",
  QUALITY_CONTROL: "PACKAGING",
  PACKAGING: "READY_FOR_PICKUP",
  READY_FOR_PICKUP: "COMPLETED",
  COMPLETED: null,
};

export const QC_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  PASSED: "Lulus",
  FAILED: "Gagal",
};

export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  ORDER_RECEIVED: "Pesanan baru",
  ORDER_DUE_SOON: "Mendekati jatuh tempo",
  ORDER_OVERDUE: "Terlambat",
  ORDER_READY_FOR_PICKUP: "Siap diambil",
  QC_FAILED: "QC gagal",
  LOW_STOCK: "Stok minimum",
  PAYMENT_PENDING: "Pembayaran menunggu",
  PAYMENT_VERIFIED: "Pembayaran terverifikasi",
  PAYMENT_UNPAID: "Belum lunas",
  EXPENSE_CANCELLED: "Pengeluaran dibatalkan",
};

export const PAYMENT_STATUSES = [
  "UNPAID",
  "PARTIAL",
  "PAID",
  "REFUNDED",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_METHODS = ["CASH", "QRIS", "BANK_TRANSFER"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PRICING_TYPE_LABELS: Record<PricingType, string> = {
  PER_KG: "Per kg",
  PER_ITEM: "Per item",
  FIXED: "Harga tetap",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  RECEIVED: "Diterima",
  SORTING: "Sortir",
  WASHING: "Dicuci",
  DRYING: "Dikeringkan",
  IRONING: "Disetrika",
  QUALITY_CONTROL: "Quality control",
  PACKAGING: "Dikemas",
  READY_FOR_PICKUP: "Siap diambil",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  UNPAID: "Belum bayar",
  PARTIAL: "Bayar sebagian",
  PAID: "Lunas",
  REFUNDED: "Dikembalikan",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Tunai",
  QRIS: "QRIS",
  BANK_TRANSFER: "Transfer bank",
};

export type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  PENDING: "Menunggu verifikasi",
  VERIFIED: "Terverifikasi",
  REJECTED: "Ditolak",
};

export const EXPENSE_STATUSES = ["ACTIVE", "CANCELLED"] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

export const EXPENSE_STATUS_LABELS: Record<ExpenseStatus, string> = {
  ACTIVE: "Aktif",
  CANCELLED: "Dibatalkan",
};

export const INVENTORY_TRANSACTION_TYPES = [
  "STOCK_IN",
  "STOCK_OUT",
  "ADJUSTMENT",
  "PURCHASE",
  "USAGE",
  "WASTE",
] as const;
export type InventoryTransactionType =
  (typeof INVENTORY_TRANSACTION_TYPES)[number];

export const INVENTORY_TRANSACTION_LABELS: Record<
  InventoryTransactionType,
  string
> = {
  STOCK_IN: "Stok masuk",
  STOCK_OUT: "Stok keluar",
  ADJUSTMENT: "Penyesuaian",
  PURCHASE: "Pembelian",
  USAGE: "Pemakaian",
  WASTE: "Waste",
};

export function isPricingType(value: string): value is PricingType {
  return (PRICING_TYPES as readonly string[]).includes(value);
}

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value);
}

export function isPaymentStatus(value: string): value is PaymentStatus {
  return (PAYMENT_STATUSES as readonly string[]).includes(value);
}

export const EMPLOYMENT_STATUSES = ["ACTIVE", "INACTIVE", "ON_LEAVE"] as const;
export type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number];

export const EMPLOYMENT_STATUS_LABELS: Record<EmploymentStatus, string> = {
  ACTIVE: "Aktif",
  INACTIVE: "Nonaktif",
  ON_LEAVE: "Cuti",
};

export const ROLE_LABELS: Record<string, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  OPERATOR: "Operator",
};
