import "server-only";

import { requirePermission } from "@/lib/auth/authorize";
import type { AuthContext } from "@/lib/auth/context";
import {
  INVENTORY_TRANSACTION_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PRICING_TYPE_LABELS,
  type InventoryTransactionType,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type PricingType,
} from "@/lib/domain/constants";
import {
  buildPaginationMeta,
  paginationRange,
  sanitizeSearchTerm,
  type Paginated,
} from "@/lib/pagination";
import { enforceRateLimit } from "@/lib/rate-limit";
import { buildReportExport, type ExportFormat } from "@/lib/reports/export";
import {
  formatPeriodLabel,
  jakartaToday,
  resolveReportPeriod,
  resolveTrendPeriod,
  type ReportPeriod,
} from "@/lib/reports/period";
import type {
  ReportFilterLabel,
  ReportKpi,
  ReportTable,
  ReportView,
} from "@/lib/reports/types";
import { mapSupabaseError } from "@/lib/rpc";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { jakartaDayRangeToUtc } from "@/lib/utils/date";
import { parseInput } from "@/lib/validation";
import {
  auditListQuerySchema,
  reportExportQuerySchema,
  reportQuerySchema,
  reportTypeSchema,
  type ReportQuery,
  type ReportType,
} from "@/lib/validations/report";
import type { PermissionCode } from "@/lib/permissions/codes";
import type { Json } from "@/types/database.types";

import { listLowStockItems, type InventoryItemDTO } from "./inventory.service";
import { getBusinessProfile } from "./settings.service";

export const REPORT_TITLES: Record<ReportType, string> = {
  revenue: "Laporan Pendapatan & Laba",
  orders: "Laporan Pesanan",
  payments: "Laporan Pembayaran",
  expenses: "Laporan Pengeluaran",
  inventory: "Laporan Inventaris",
  services: "Laporan Performa Layanan",
  customers: "Laporan Pelanggan",
  employees: "Laporan Aktivitas Karyawan",
  delayed: "Laporan Pesanan Terlambat",
};

const REPORT_PERMISSIONS: Record<ReportType, PermissionCode> = {
  revenue: "reports.financial.view",
  payments: "reports.financial.view",
  expenses: "reports.financial.view",
  orders: "reports.operational.view",
  inventory: "reports.operational.view",
  services: "reports.operational.view",
  customers: "reports.operational.view",
  employees: "reports.operational.view",
  delayed: "reports.operational.view",
};

export function reportPermissionFor(type: ReportType): PermissionCode {
  return REPORT_PERMISSIONS[type];
}

export function allowedReportTypes(context: AuthContext): ReportType[] {
  return (Object.keys(REPORT_PERMISSIONS) as ReportType[]).filter((type) =>
    context.permissions.has(REPORT_PERMISSIONS[type]),
  );
}

type DashboardSummary = {
  date: string;
  include_financial: boolean;
  total_orders_today: number;
  new_orders: number;
  in_progress_orders: number;
  ready_for_pickup_orders: number;
  overdue_orders: number;
  revenue_today: number | null;
  cash_received_today: number | null;
  receivables: number | null;
  expenses_today: number | null;
  net_profit_estimate: number | null;
};

type DashboardTrend = {
  start_date: string;
  end_date: string;
  include_financial: boolean;
  series: { date: string; order_count: number; revenue: number | null }[];
};

type RevenueReport = {
  start_date: string;
  end_date: string;
  revenue: number;
  cash_received: number;
  outstanding_receivables: number;
  expenses: number;
  inventory_usage_cost: number;
  gross_profit_estimate: number;
  net_profit_estimate: number;
  daily: { date: string; revenue: number; cash_received: number; expenses: number }[];
};

type PaymentsReport = {
  start_date: string;
  end_date: string;
  verified_amount: number;
  verified_count: number;
  pending_amount: number;
  pending_count: number;
  rejected_amount: number;
  rejected_count: number;
  reversal_amount: number;
  reversal_count: number;
  cash_received: number;
  by_method: {
    payment_method: PaymentMethod;
    verified_amount: number;
    verified_count: number;
    pending_amount: number;
    pending_count: number;
    rejected_amount: number;
    rejected_count: number;
  }[];
  daily: {
    date: string;
    verified_amount: number;
    reversal_amount: number;
    cash_received: number;
  }[];
};

type ExpensesReport = {
  start_date: string;
  end_date: string;
  total_expenses: number;
  expense_count: number;
  by_category: {
    category_id: string;
    category_name: string;
    total_amount: number;
    count: number;
  }[];
  daily: { date: string; total_amount: number }[];
};

type OrdersReport = {
  start_date: string;
  end_date: string;
  include_financial: boolean;
  filters: {
    status: OrderStatus | null;
    payment_status: PaymentStatus | null;
    service_id: string | null;
    employee_id: string | null;
  };
  total_orders: number;
  revenue: number | null;
  by_status: { status: OrderStatus; count: number; total_amount: number | null }[];
  by_payment_status: {
    payment_status: PaymentStatus;
    count: number;
    total_amount: number | null;
  }[];
  daily: { date: string; order_count: number; revenue: number | null }[];
};

type InventoryReport = {
  start_date: string;
  end_date: string;
  include_financial: boolean;
  total_items: number;
  low_stock_count: number;
  inventory_value: number | null;
  usage_cost: number | null;
  movements: {
    transaction_type: InventoryTransactionType;
    count: number;
    quantity: number;
    total_cost: number | null;
  }[];
  low_stock: {
    id: string;
    name: string;
    unit: string;
    current_stock: number;
    minimum_stock: number;
  }[];
};

type ServicesReport = {
  start_date: string;
  end_date: string;
  include_financial: boolean;
  rows: {
    service_name: string;
    pricing_type: PricingType;
    item_count: number;
    order_count: number;
    total_quantity: number;
    revenue: number | null;
  }[];
};

type CustomersReport = {
  start_date: string;
  end_date: string;
  include_financial: boolean;
  rows: {
    customer_id: string;
    customer_name: string;
    order_count: number;
    total_spending: number | null;
    total_paid: number | null;
    last_order_at: string;
  }[];
};

type EmployeesReport = {
  start_date: string;
  end_date: string;
  rows: {
    profile_id: string;
    full_name: string;
    orders_received: number;
    status_changes: number;
    qc_submissions: number;
    payments_verified: number;
  }[];
};

type DelayedReport = {
  as_of: string;
  include_financial: boolean;
  rows: {
    order_id: string;
    order_number: string;
    customer_name: string;
    order_status: OrderStatus;
    payment_status: PaymentStatus;
    due_date: string;
    days_overdue: number;
    total_amount: number | null;
  }[];
};

function asData<T>(value: Json | null): T {
  return (value ?? {}) as unknown as T;
}

async function callRpc<T>(
  name:
    | "get_dashboard_summary"
    | "get_dashboard_trend"
    | "report_revenue"
    | "report_payments"
    | "report_expenses"
    | "report_orders"
    | "report_inventory"
    | "report_services"
    | "report_customers"
    | "report_employees"
    | "report_delayed",
  args: Record<string, unknown>,
): Promise<T> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc(
    name as never,
    args as never,
  );
  if (error) throw mapSupabaseError(error);
  return asData<T>(data as Json | null);
}

function buildFilters(
  period: ReportPeriod,
  query: ReportQuery,
  extra: ReportFilterLabel[] = [],
): ReportFilterLabel[] {
  const filters: ReportFilterLabel[] = [
    { label: "Periode", value: formatPeriodLabel(period) },
  ];
  if (query.status) {
    filters.push({ label: "Status pesanan", value: ORDER_STATUS_LABELS[query.status] });
  }
  if (query.payment_status) {
    filters.push({
      label: "Status pembayaran",
      value: PAYMENT_STATUS_LABELS[query.payment_status],
    });
  }
  return [...filters, ...extra];
}

async function resolveFilterNames(query: ReportQuery): Promise<ReportFilterLabel[]> {
  const extras: ReportFilterLabel[] = [];
  if (!query.service_id && !query.employee_id) return extras;

  const supabase = await createServerSupabaseClient();
  if (query.service_id) {
    const { data } = await supabase
      .from("services")
      .select("name")
      .eq("id", query.service_id)
      .maybeSingle();
    extras.push({ label: "Layanan", value: data?.name ?? query.service_id });
  }
  if (query.employee_id) {
    const { data } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", query.employee_id)
      .maybeSingle();
    extras.push({ label: "Karyawan", value: data?.full_name ?? query.employee_id });
  }
  return extras;
}

export async function getReportView(
  rawType: string,
  rawQuery: unknown,
  context: AuthContext,
): Promise<ReportView> {
  const type = parseInput(reportTypeSchema, rawType);
  requirePermission(context, REPORT_PERMISSIONS[type]);
  const query = parseInput(reportQuerySchema, rawQuery);
  const period = resolveReportPeriod(query);
  const generatedAt = new Date().toISOString();

  switch (type) {
    case "revenue": {
      const data = await callRpc<RevenueReport>("report_revenue", {
        p_start: period.startDate,
        p_end: period.endDate,
      });
      return {
        type,
        title: REPORT_TITLES.revenue,
        period,
        generatedAt,
        includeFinancial: true,
        filters: buildFilters(period, query),
        kpis: [
          { label: "Omzet", value: data.revenue, kind: "currency", hint: "Total pesanan non-batal pada periode." },
          { label: "Pembayaran diterima", value: data.cash_received, kind: "currency", hint: "Pembayaran terverifikasi dikurangi reversal pada periode." },
          { label: "Piutang pesanan", value: data.outstanding_receivables, kind: "currency", hint: "Sisa tagihan pesanan non-batal per akhir periode." },
          { label: "Pengeluaran", value: data.expenses, kind: "currency", hint: "Pengeluaran aktif pada periode." },
          { label: "Estimasi laba kotor", value: data.gross_profit_estimate, kind: "currency", hint: "Omzet - biaya pemakaian/waste stok." },
          { label: "Estimasi laba bersih", value: data.net_profit_estimate, kind: "currency", hint: "Omzet - pengeluaran (estimasi, bukan laporan akuntansi resmi)." },
        ],
        tables: [
          {
            title: "Rincian harian",
            columns: [
              { key: "date", label: "Tanggal", kind: "date" },
              { key: "revenue", label: "Omzet", kind: "currency" },
              { key: "cash_received", label: "Pembayaran diterima", kind: "currency" },
              { key: "expenses", label: "Pengeluaran", kind: "currency" },
            ],
            rows: data.daily.map((row) => ({ ...row })),
            emptyMessage: "Belum ada data pendapatan pada periode ini.",
          },
        ],
        chart: {
          title: "Tren omzet, pembayaran diterima, dan pengeluaran",
          series: [
            { key: "revenue", label: "Omzet", kind: "currency" },
            { key: "cash_received", label: "Pembayaran diterima", kind: "currency" },
            { key: "expenses", label: "Pengeluaran", kind: "currency" },
          ],
          points: data.daily.map((row) => ({ ...row })),
        },
      };
    }

    case "orders": {
      const data = await callRpc<OrdersReport>("report_orders", {
        p_start: period.startDate,
        p_end: period.endDate,
        p_status: query.status ?? null,
        p_payment_status: query.payment_status ?? null,
        p_service_id: query.service_id ?? null,
        p_employee_id: query.employee_id ?? null,
      });
      const extraFilters = await resolveFilterNames(query);
      const kpis: ReportKpi[] = [
        { label: "Total pesanan", value: data.total_orders, kind: "number" },
      ];
      if (data.include_financial) {
        kpis.push({ label: "Omzet", value: data.revenue, kind: "currency" });
      }
      const tables: ReportTable[] = [
        {
          title: "Ringkasan per status pesanan",
          columns: [
            { key: "status", label: "Status" },
            { key: "count", label: "Jumlah", kind: "number" },
            ...(data.include_financial
              ? [{ key: "total_amount", label: "Total", kind: "currency" as const }]
              : []),
          ],
          rows: data.by_status.map((row) => ({
            status: ORDER_STATUS_LABELS[row.status] ?? row.status,
            count: row.count,
            total_amount: row.total_amount,
          })),
          emptyMessage: "Tidak ada pesanan pada periode ini.",
        },
        {
          title: "Ringkasan per status pembayaran",
          columns: [
            { key: "payment_status", label: "Status pembayaran" },
            { key: "count", label: "Jumlah", kind: "number" },
            ...(data.include_financial
              ? [{ key: "total_amount", label: "Total", kind: "currency" as const }]
              : []),
          ],
          rows: data.by_payment_status.map((row) => ({
            payment_status: PAYMENT_STATUS_LABELS[row.payment_status] ?? row.payment_status,
            count: row.count,
            total_amount: row.total_amount,
          })),
          emptyMessage: "Tidak ada pesanan pada periode ini.",
        },
        {
          title: "Rincian harian",
          columns: [
            { key: "date", label: "Tanggal", kind: "date" },
            { key: "order_count", label: "Jumlah pesanan", kind: "number" },
            ...(data.include_financial
              ? [{ key: "revenue", label: "Omzet", kind: "currency" as const }]
              : []),
          ],
          rows: data.daily.map((row) => ({ ...row })),
          emptyMessage: "Tidak ada pesanan pada periode ini.",
        },
      ];
      return {
        type,
        title: REPORT_TITLES.orders,
        period,
        generatedAt,
        includeFinancial: data.include_financial,
        filters: buildFilters(period, query, extraFilters),
        kpis,
        tables,
        chart: {
          title: data.include_financial ? "Tren jumlah pesanan dan omzet" : "Tren jumlah pesanan",
          series: [
            { key: "order_count", label: "Jumlah pesanan", kind: "number" },
            ...(data.include_financial
              ? [{ key: "revenue", label: "Omzet", kind: "currency" as const }]
              : []),
          ],
          points: data.daily.map((row) => ({ ...row })),
        },
      };
    }

    case "payments": {
      const data = await callRpc<PaymentsReport>("report_payments", {
        p_start: period.startDate,
        p_end: period.endDate,
      });
      return {
        type,
        title: REPORT_TITLES.payments,
        period,
        generatedAt,
        includeFinancial: true,
        filters: buildFilters(period, query),
        kpis: [
          { label: "Pembayaran terverifikasi", value: data.verified_amount, kind: "currency", hint: `${data.verified_count} transaksi` },
          { label: "Menunggu verifikasi", value: data.pending_amount, kind: "currency", hint: `${data.pending_count} transaksi (tidak dihitung kas diterima)` },
          { label: "Pembayaran ditolak", value: data.rejected_amount, kind: "currency", hint: `${data.rejected_count} transaksi` },
          { label: "Reversal", value: data.reversal_amount, kind: "currency", hint: `${data.reversal_count} transaksi` },
          { label: "Kas diterima", value: data.cash_received, kind: "currency", hint: "Pembayaran terverifikasi dikurangi reversal pada periode." },
        ],
        tables: [
          {
            title: "Ringkasan per metode",
            columns: [
              { key: "payment_method", label: "Metode" },
              { key: "verified_amount", label: "Terverifikasi", kind: "currency" },
              { key: "verified_count", label: "Jml", kind: "number" },
              { key: "pending_amount", label: "Menunggu", kind: "currency" },
              { key: "pending_count", label: "Jml", kind: "number" },
              { key: "rejected_amount", label: "Ditolak", kind: "currency" },
              { key: "rejected_count", label: "Jml", kind: "number" },
            ],
            rows: data.by_method.map((row) => ({
              ...row,
              payment_method: PAYMENT_METHOD_LABELS[row.payment_method] ?? row.payment_method,
            })),
            emptyMessage: "Belum ada pembayaran pada periode ini.",
          },
          {
            title: "Rincian harian",
            columns: [
              { key: "date", label: "Tanggal", kind: "date" },
              { key: "verified_amount", label: "Terverifikasi", kind: "currency" },
              { key: "reversal_amount", label: "Reversal", kind: "currency" },
              { key: "cash_received", label: "Kas diterima", kind: "currency" },
            ],
            rows: data.daily.map((row) => ({ ...row })),
            emptyMessage: "Belum ada pembayaran pada periode ini.",
          },
        ],
        chart: {
          title: "Tren pembayaran diterima dan reversal",
          series: [
            { key: "verified_amount", label: "Terverifikasi", kind: "currency" },
            { key: "reversal_amount", label: "Reversal", kind: "currency" },
            { key: "cash_received", label: "Kas diterima", kind: "currency" },
          ],
          points: data.daily.map((row) => ({ ...row })),
        },
      };
    }

    case "expenses": {
      const data = await callRpc<ExpensesReport>("report_expenses", {
        p_start: period.startDate,
        p_end: period.endDate,
      });
      return {
        type,
        title: REPORT_TITLES.expenses,
        period,
        generatedAt,
        includeFinancial: true,
        filters: buildFilters(period, query),
        kpis: [
          { label: "Total pengeluaran", value: data.total_expenses, kind: "currency", hint: "Hanya pengeluaran berstatus aktif." },
          { label: "Jumlah transaksi", value: data.expense_count, kind: "number" },
        ],
        tables: [
          {
            title: "Pengeluaran per kategori",
            columns: [
              { key: "category_name", label: "Kategori" },
              { key: "count", label: "Jumlah transaksi", kind: "number" },
              { key: "total_amount", label: "Total", kind: "currency" },
            ],
            rows: data.by_category.map((row) => ({ ...row })),
            emptyMessage: "Belum ada pengeluaran aktif pada periode ini.",
          },
          {
            title: "Rincian harian",
            columns: [
              { key: "date", label: "Tanggal", kind: "date" },
              { key: "total_amount", label: "Total pengeluaran", kind: "currency" },
            ],
            rows: data.daily.map((row) => ({ ...row })),
            emptyMessage: "Belum ada pengeluaran aktif pada periode ini.",
          },
        ],
        chart: {
          title: "Tren pengeluaran harian",
          series: [{ key: "total_amount", label: "Pengeluaran", kind: "currency" }],
          points: data.daily.map((row) => ({ ...row })),
        },
      };
    }

    case "inventory": {
      const data = await callRpc<InventoryReport>("report_inventory", {
        p_start: period.startDate,
        p_end: period.endDate,
      });
      const kpis: ReportKpi[] = [
        { label: "Item aktif", value: data.total_items, kind: "number" },
        { label: "Stok menipis", value: data.low_stock_count, kind: "number", hint: "Item aktif dengan stok <= stok minimum." },
      ];
      if (data.include_financial) {
        kpis.push(
          { label: "Nilai persediaan", value: data.inventory_value, kind: "currency", hint: "Stok saat ini x harga rata-rata." },
          { label: "Biaya pemakaian/waste", value: data.usage_cost, kind: "currency", hint: "Transaksi USAGE/WASTE pada periode." },
        );
      }
      return {
        type,
        title: REPORT_TITLES.inventory,
        period,
        generatedAt,
        includeFinancial: data.include_financial,
        filters: buildFilters(period, query),
        kpis,
        tables: [
          {
            title: "Pergerakan stok",
            columns: [
              { key: "transaction_type", label: "Tipe" },
              { key: "count", label: "Jumlah transaksi", kind: "number" },
              { key: "quantity", label: "Total kuantitas", kind: "quantity" },
              ...(data.include_financial
                ? [{ key: "total_cost", label: "Total biaya", kind: "currency" as const }]
                : []),
            ],
            rows: data.movements.map((row) => ({
              ...row,
              transaction_type:
                INVENTORY_TRANSACTION_LABELS[row.transaction_type] ?? row.transaction_type,
            })),
            emptyMessage: "Belum ada pergerakan stok pada periode ini.",
          },
          {
            title: "Item stok menipis",
            columns: [
              { key: "name", label: "Item" },
              { key: "unit", label: "Satuan" },
              { key: "current_stock", label: "Stok saat ini", kind: "quantity" },
              { key: "minimum_stock", label: "Stok minimum", kind: "quantity" },
            ],
            rows: data.low_stock.map((row) => ({ ...row })),
            emptyMessage: "Tidak ada item dengan stok menipis.",
          },
        ],
      };
    }

    case "services": {
      const data = await callRpc<ServicesReport>("report_services", {
        p_start: period.startDate,
        p_end: period.endDate,
      });
      return {
        type,
        title: REPORT_TITLES.services,
        period,
        generatedAt,
        includeFinancial: data.include_financial,
        filters: buildFilters(period, query),
        kpis: [],
        tables: [
          {
            title: "Performa layanan",
            columns: [
              { key: "service_name", label: "Layanan" },
              { key: "pricing_type", label: "Tipe harga" },
              { key: "order_count", label: "Jumlah pesanan", kind: "number" },
              { key: "item_count", label: "Jumlah item", kind: "number" },
              { key: "total_quantity", label: "Total kuantitas", kind: "quantity" },
              ...(data.include_financial
                ? [{ key: "revenue", label: "Omzet", kind: "currency" as const }]
                : []),
            ],
            rows: data.rows.map((row) => ({
              ...row,
              pricing_type: PRICING_TYPE_LABELS[row.pricing_type] ?? row.pricing_type,
            })),
            emptyMessage: "Belum ada item pesanan pada periode ini.",
          },
        ],
      };
    }

    case "customers": {
      const data = await callRpc<CustomersReport>("report_customers", {
        p_start: period.startDate,
        p_end: period.endDate,
      });
      return {
        type,
        title: REPORT_TITLES.customers,
        period,
        generatedAt,
        includeFinancial: data.include_financial,
        filters: buildFilters(period, query),
        kpis: [],
        tables: [
          {
            title: "Pelanggan teraktif",
            columns: [
              { key: "customer_name", label: "Pelanggan" },
              { key: "order_count", label: "Jumlah pesanan", kind: "number" },
              ...(data.include_financial
                ? [
                    { key: "total_spending", label: "Total belanja", kind: "currency" as const },
                    { key: "total_paid", label: "Total terbayar", kind: "currency" as const },
                  ]
                : []),
              { key: "last_order_at", label: "Pesanan terakhir", kind: "datetime" },
            ],
            rows: data.rows.map((row) => ({ ...row })),
            emptyMessage: "Belum ada pesanan pelanggan pada periode ini.",
          },
        ],
      };
    }

    case "employees": {
      const data = await callRpc<EmployeesReport>("report_employees", {
        p_start: period.startDate,
        p_end: period.endDate,
      });
      return {
        type,
        title: REPORT_TITLES.employees,
        period,
        generatedAt,
        includeFinancial: false,
        filters: buildFilters(period, query),
        kpis: [],
        tables: [
          {
            title: "Aktivitas karyawan",
            columns: [
              { key: "full_name", label: "Karyawan" },
              { key: "orders_received", label: "Pesanan diterima", kind: "number" },
              { key: "status_changes", label: "Perubahan status", kind: "number" },
              { key: "qc_submissions", label: "Pemeriksaan QC", kind: "number" },
              { key: "payments_verified", label: "Pembayaran diverifikasi", kind: "number" },
            ],
            rows: data.rows.map((row) => ({ ...row })),
            emptyMessage: "Belum ada aktivitas karyawan pada periode ini.",
          },
        ],
      };
    }

    case "delayed": {
      const data = await callRpc<DelayedReport>("report_delayed", {
        p_as_of: period.endDate,
      });
      return {
        type,
        title: REPORT_TITLES.delayed,
        period,
        generatedAt,
        includeFinancial: data.include_financial,
        filters: buildFilters(period, query, [
          { label: "Per tanggal", value: period.endDate },
        ]),
        kpis: [
          { label: "Pesanan terlambat", value: data.rows.length, kind: "number" },
        ],
        tables: [
          {
            title: "Pesanan melewati jatuh tempo",
            columns: [
              { key: "order_number", label: "No. pesanan" },
              { key: "customer_name", label: "Pelanggan" },
              { key: "order_status", label: "Status" },
              { key: "payment_status", label: "Status bayar" },
              { key: "due_date", label: "Jatuh tempo", kind: "datetime" },
              { key: "days_overdue", label: "Hari terlambat", kind: "number" },
              ...(data.include_financial
                ? [{ key: "total_amount", label: "Total", kind: "currency" as const }]
                : []),
            ],
            rows: data.rows.map((row) => ({
              ...row,
              order_status: ORDER_STATUS_LABELS[row.order_status] ?? row.order_status,
              payment_status: PAYMENT_STATUS_LABELS[row.payment_status] ?? row.payment_status,
            })),
            emptyMessage: "Tidak ada pesanan terlambat per tanggal tersebut.",
          },
        ],
      };
    }
  }
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export type DashboardRecentOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  order_status: OrderStatus;
  payment_status: PaymentStatus | null;
  total_amount: number | null;
  created_at: string;
};

export type DashboardDueOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  order_status: OrderStatus;
  due_date: string;
  is_overdue: boolean;
};

export type DashboardUnpaidOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  payment_status: PaymentStatus;
  due_date: string | null;
  total_amount: number | null;
};

export type DashboardServicePerformance = {
  service_name: string;
  order_count: number;
  item_count: number;
  total_quantity: number;
  revenue: number | null;
};

export type DashboardExpenseCategory = {
  category_name: string;
  total_amount: number;
};

export type DashboardView = {
  today: string;
  summary: DashboardSummary;
  trend: DashboardTrend;
  includeFinancial: boolean;
  canViewPayments: boolean;
  canViewInventory: boolean;
  recentOrders: DashboardRecentOrder[];
  dueSoon: DashboardDueOrder[];
  unpaid: DashboardUnpaidOrder[];
  lowStock: InventoryItemDTO[];
  servicePerformance: DashboardServicePerformance[];
  expenseBreakdown: DashboardExpenseCategory[];
};

const DUE_SOON_WINDOW_MS = 24 * 60 * 60 * 1000;

async function customerNameMap(
  customerIds: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(customerIds.filter(Boolean))];
  const map = new Map<string, string>();
  if (unique.length === 0) return map;

  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("customers")
    .select("id, name")
    .in("id", unique);
  for (const row of data ?? []) {
    map.set(row.id, row.name);
  }
  return map;
}

export async function getDashboardView(
  context: AuthContext,
): Promise<DashboardView> {
  requirePermission(context, "dashboard.view");

  const supabase = await createServerSupabaseClient();
  const today = jakartaToday();
  const trendPeriod = resolveTrendPeriod();
  const includeFinancial = context.permissions.has("dashboard.financial.view");
  const canViewPayments = context.permissions.has("payments.view");
  const canViewInventory = context.permissions.has("inventory.view");
  const canViewReports = context.permissions.has("reports.operational.view");
  const canViewFinancialReports = context.permissions.has("reports.financial.view");

  const [summary, trend] = await Promise.all([
    callRpc<DashboardSummary>("get_dashboard_summary", { p_date: today }),
    callRpc<DashboardTrend>("get_dashboard_trend", {
      p_start: trendPeriod.startDate,
      p_end: trendPeriod.endDate,
    }),
  ]);

  const recentQuery = supabase
    .from("orders")
    .select("id, order_number, customer_id, order_status, payment_status, total_amount, created_at")
    .order("created_at", { ascending: false })
    .limit(5);

  const dueQuery = supabase
    .from("orders")
    .select("id, order_number, customer_id, order_status, due_date")
    .not("order_status", "in", "(COMPLETED,CANCELLED)")
    .not("due_date", "is", null)
    .order("due_date", { ascending: true })
    .limit(30);

  const unpaidQuery = canViewPayments
    ? supabase
        .from("orders")
        .select("id, order_number, customer_id, payment_status, due_date, total_amount")
        .not("order_status", "eq", "CANCELLED")
        .in("payment_status", ["UNPAID", "PARTIAL"])
        .order("due_date", { ascending: true })
        .limit(8)
    : Promise.resolve({ data: [], error: null });

  const [recentResult, dueResult, unpaidResult, lowStock, monthPeriod] = await Promise.all([
    recentQuery,
    dueQuery,
    unpaidQuery,
    canViewInventory ? listLowStockItems(context) : Promise.resolve([]),
    Promise.resolve(resolveReportPeriod({}, new Date())),
  ]);

  if (recentResult.error) throw mapSupabaseError(recentResult.error);
  if (dueResult.error) throw mapSupabaseError(dueResult.error);
  if (unpaidResult.error) throw mapSupabaseError(unpaidResult.error);

  const now = Date.now();
  const dueSoonRows = (dueResult.data ?? [])
    .filter((row) => {
      if (!row.due_date) return false;
      return new Date(row.due_date).getTime() <= now + DUE_SOON_WINDOW_MS;
    })
    .slice(0, 8);

  const allCustomerIds = [
    ...(recentResult.data ?? []).map((row) => row.customer_id),
    ...dueSoonRows.map((row) => row.customer_id),
    ...((unpaidResult.data ?? []) as { customer_id: string }[]).map((row) => row.customer_id),
  ];
  const names = await customerNameMap(allCustomerIds);

  const recentOrders: DashboardRecentOrder[] = (recentResult.data ?? []).map((row) => ({
    id: row.id,
    order_number: row.order_number,
    customer_name: names.get(row.customer_id) ?? "—",
    order_status: row.order_status as OrderStatus,
    payment_status: canViewPayments ? (row.payment_status as PaymentStatus) : null,
    total_amount: includeFinancial ? row.total_amount : null,
    created_at: row.created_at,
  }));

  const dueSoon: DashboardDueOrder[] = dueSoonRows.map((row) => ({
    id: row.id,
    order_number: row.order_number,
    customer_name: names.get(row.customer_id) ?? "—",
    order_status: row.order_status as OrderStatus,
    due_date: row.due_date as string,
    is_overdue: new Date(row.due_date as string).getTime() < now,
  }));

  const unpaid: DashboardUnpaidOrder[] = (
    (unpaidResult.data ?? []) as {
      id: string;
      order_number: string;
      customer_id: string;
      payment_status: string;
      due_date: string | null;
      total_amount: number;
    }[]
  ).map((row) => ({
    id: row.id,
    order_number: row.order_number,
    customer_name: names.get(row.customer_id) ?? "—",
    payment_status: row.payment_status as PaymentStatus,
    due_date: row.due_date,
    total_amount: includeFinancial ? row.total_amount : null,
  }));

  let servicePerformance: DashboardServicePerformance[] = [];
  if (canViewReports) {
    const services = await callRpc<ServicesReport>("report_services", {
      p_start: monthPeriod.startDate,
      p_end: monthPeriod.endDate,
    });
    servicePerformance = services.rows.slice(0, 5).map((row) => ({
      service_name: row.service_name,
      order_count: row.order_count,
      item_count: row.item_count,
      total_quantity: Number(row.total_quantity),
      revenue: services.include_financial ? row.revenue : null,
    }));
  }

  let expenseBreakdown: DashboardExpenseCategory[] = [];
  if (canViewFinancialReports) {
    const expenses = await callRpc<ExpensesReport>("report_expenses", {
      p_start: monthPeriod.startDate,
      p_end: monthPeriod.endDate,
    });
    expenseBreakdown = expenses.by_category.slice(0, 6).map((row) => ({
      category_name: row.category_name,
      total_amount: row.total_amount,
    }));
  }

  return {
    today,
    summary,
    trend,
    includeFinancial,
    canViewPayments,
    canViewInventory,
    recentOrders,
    dueSoon,
    unpaid,
    lowStock: lowStock.slice(0, 8),
    servicePerformance,
    expenseBreakdown,
  };
}

// ---------------------------------------------------------------------------
// Audit log (OWNER)
// ---------------------------------------------------------------------------

export type AuditLogDTO = {
  id: string;
  user_id: string | null;
  user_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_values: Json | null;
  new_values: Json | null;
  created_at: string;
};

export async function listAuditLogs(
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<AuditLogDTO>> {
  requirePermission(context, "audit.view");
  const query = parseInput(auditListQuerySchema, rawQuery);
  const supabase = await createServerSupabaseClient();

  let builder = supabase.from("audit_logs").select("*", { count: "exact" });

  if (query.action) builder = builder.eq("action", query.action);
  if (query.entity_type) builder = builder.eq("entity_type", query.entity_type);
  if (query.user_id) builder = builder.eq("user_id", query.user_id);

  const term = query.search ? sanitizeSearchTerm(query.search) : "";
  if (term) {
    builder = builder.or(
      `action.ilike."%${term}%",entity_type.ilike."%${term}%"`,
    );
  }

  const { startIso, endIso } = jakartaDayRangeToUtc(
    query.start_date,
    query.end_date,
  );
  if (startIso) builder = builder.gte("created_at", startIso);
  if (endIso) builder = builder.lt("created_at", endIso);

  builder = builder.order("created_at", { ascending: false });

  const { from, to } = paginationRange(query.page, query.limit);
  const { data, error, count } = await builder.range(from, to);
  if (error) throw mapSupabaseError(error);

  const rows = data ?? [];
  const userIds = [
    ...new Set(rows.map((row) => row.user_id).filter((id): id is string => Boolean(id))),
  ];
  const nameMap = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", userIds);
    for (const profile of profiles ?? []) {
      nameMap.set(profile.id, profile.full_name);
    }
  }

  return {
    items: rows.map((row) => ({
      id: row.id,
      user_id: row.user_id,
      user_name: row.user_id ? (nameMap.get(row.user_id) ?? null) : null,
      action: row.action,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      old_values: row.old_values,
      new_values: row.new_values,
      created_at: row.created_at,
    })),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Ekspor
// ---------------------------------------------------------------------------

export async function exportReport(
  rawType: string,
  rawQuery: unknown,
  context: AuthContext,
): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
  requirePermission(context, "reports.export");
  enforceRateLimit(`report-export:${context.userId}`, {
    limit: 10,
    windowMs: 60_000,
  });

  const query = parseInput(reportExportQuerySchema, rawQuery);
  const type = parseInput(reportTypeSchema, rawType);
  requirePermission(context, REPORT_PERMISSIONS[type]);

  const view = await getReportView(type, query, context);
  const business = await getBusinessProfile();
  const format = query.format as ExportFormat;
  const file = await buildReportExport(view, format, business);

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("log_report_export", {
    p_report_type: view.type,
    p_format: format,
    p_filters: {
      start_date: view.period.startDate,
      end_date: view.period.endDate,
      ...(query.status ? { status: query.status } : {}),
      ...(query.payment_status ? { payment_status: query.payment_status } : {}),
      ...(query.service_id ? { service_id: query.service_id } : {}),
      ...(query.employee_id ? { employee_id: query.employee_id } : {}),
    },
  });
  if (error) throw mapSupabaseError(error);

  return file;
}
