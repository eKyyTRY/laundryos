import { Download, FileSpreadsheet, FileText } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
} from "@/lib/domain/constants";
import {
  addDays,
  firstDayOfMonth,
  jakartaToday,
} from "@/lib/reports/period";
import { cn } from "@/lib/utils/cn";
import type { ReportType } from "@/lib/validations/report";

import { REPORT_TITLES } from "@/services/report.service";

type ReportFiltersProps = {
  type: ReportType;
  allowedTypes: ReportType[];
  values: {
    start_date?: string;
    end_date?: string;
    status?: string;
    payment_status?: string;
    service_id?: string;
    employee_id?: string;
  };
  period: { startDate: string; endDate: string };
  canExport: boolean;
};

function buildQueryString(
  type: ReportType,
  values: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams();
  params.set("jenis", type);
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
  }
  return params.toString();
}

export function ReportFilters({
  type,
  allowedTypes,
  values,
  period,
  canExport,
}: ReportFiltersProps) {
  const today = jakartaToday();
  const presets = [
    { label: "Hari ini", start: today, end: today },
    { label: "7 hari", start: addDays(today, -6), end: today },
    { label: "Bulan ini", start: firstDayOfMonth(today), end: today },
  ];

  const exportValues = {
    start_date: period.startDate,
    end_date: period.endDate,
    status: values.status,
    payment_status: values.payment_status,
    service_id: values.service_id,
    employee_id: values.employee_id,
  };
  const exportQuery = new URLSearchParams();
  for (const [key, value] of Object.entries(exportValues)) {
    if (value) exportQuery.set(key, value);
  }

  return (
    <div className="space-y-4">
      <nav aria-label="Jenis laporan" className="flex flex-wrap gap-2">
        {allowedTypes.map((item) => {
          const href = `/reports?${buildQueryString(item, {
            start_date: values.start_date,
            end_date: values.end_date,
            status: item === "orders" ? values.status : undefined,
            payment_status: item === "orders" ? values.payment_status : undefined,
          })}`;
          const active = item === type;
          return (
            <Button
              key={item}
              asChild
              size="sm"
              variant={active ? "default" : "outline"}
            >
              <Link href={href} aria-current={active ? "page" : undefined}>
                {REPORT_TITLES[item].replace("Laporan ", "")}
              </Link>
            </Button>
          );
        })}
      </nav>

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 lg:flex-row lg:items-end lg:justify-between">
        <form
          method="get"
          action="/reports"
          className="flex flex-1 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
        >
          <input type="hidden" name="jenis" value={type} />
          <div className="space-y-1.5">
            <Label htmlFor="start_date" className="text-xs">
              Tanggal mulai
            </Label>
            <Input
              id="start_date"
              name="start_date"
              type="date"
              defaultValue={period.startDate}
              className="w-full sm:w-44"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="end_date" className="text-xs">
              Tanggal akhir
            </Label>
            <Input
              id="end_date"
              name="end_date"
              type="date"
              defaultValue={period.endDate}
              className="w-full sm:w-44"
            />
          </div>
          {type === "orders" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="status" className="text-xs">
                  Status pesanan
                </Label>
                <Select
                  id="status"
                  name="status"
                  defaultValue={values.status ?? ""}
                  className="w-full sm:w-44"
                >
                  <option value="">Semua status</option>
                  {ORDER_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {ORDER_STATUS_LABELS[status]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="payment_status" className="text-xs">
                  Status pembayaran
                </Label>
                <Select
                  id="payment_status"
                  name="payment_status"
                  defaultValue={values.payment_status ?? ""}
                  className="w-full sm:w-44"
                >
                  <option value="">Semua status</option>
                  {PAYMENT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {PAYMENT_STATUS_LABELS[status]}
                    </option>
                  ))}
                </Select>
              </div>
            </>
          ) : null}
          <Button type="submit" size="sm" className="h-10">
            Terapkan
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {presets.map((preset) => (
            <Link
              key={preset.label}
              href={`/reports?${buildQueryString(type, {
                start_date: preset.start,
                end_date: preset.end,
                status: type === "orders" ? values.status : undefined,
                payment_status:
                  type === "orders" ? values.payment_status : undefined,
              })}`}
              className={cn(
                "rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground",
              )}
            >
              {preset.label}
            </Link>
          ))}
        </div>
      </div>

      {canExport ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Download aria-hidden="true" className="size-3.5" />
            Ekspor:
          </span>
          <Button asChild size="sm" variant="outline">
            <a
              href={`/api/v1/reports/${type}/export?format=pdf&${exportQuery.toString()}`}
            >
              <FileText aria-hidden="true" />
              PDF
            </a>
          </Button>
          <Button asChild size="sm" variant="outline">
            <a
              href={`/api/v1/reports/${type}/export?format=xlsx&${exportQuery.toString()}`}
            >
              <FileSpreadsheet aria-hidden="true" />
              XLSX
            </a>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
