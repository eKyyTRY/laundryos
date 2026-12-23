import { Hash, Package, Wallet } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  ReportColumnKind,
  ReportValue,
  ReportView as ReportViewData,
} from "@/lib/reports/types";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQuantity,
} from "@/lib/utils/format";

import { ReportChart } from "./report-chart";

export function formatReportCell(
  value: ReportValue,
  kind: ReportColumnKind = "text",
): string {
  if (value === null || value === undefined) return "—";
  switch (kind) {
    case "currency":
      return typeof value === "number" ? formatCurrency(value) : String(value);
    case "number":
      return typeof value === "number"
        ? new Intl.NumberFormat("id-ID").format(value)
        : String(value);
    case "quantity":
      return typeof value === "number" ? formatQuantity(value) : String(value);
    case "date":
      return formatDate(`${String(value)}T12:00:00+07:00`);
    case "datetime":
      return formatDateTime(String(value));
    default:
      return String(value);
  }
}

function formatKpi(kind: "currency" | "number" | "quantity", value: number | null): string {
  if (value === null) return "—";
  if (kind === "currency") return formatCurrency(value);
  if (kind === "quantity") return formatQuantity(value);
  return new Intl.NumberFormat("id-ID").format(value);
}

function kpiIcon(kind: "currency" | "number" | "quantity") {
  if (kind === "currency") return Wallet;
  if (kind === "quantity") return Package;
  return Hash;
}

export function ReportView({ view }: { view: ReportViewData }) {
  return (
    <div className="space-y-6">
      {view.kpis.length > 0 ? (
        <section
          aria-label="Ringkasan laporan"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        >
          {view.kpis.map((kpi) => (
            <StatCard
              key={kpi.label}
              label={kpi.label}
              value={formatKpi(kpi.kind, kpi.value)}
              hint={kpi.hint}
              icon={kpiIcon(kpi.kind)}
            />
          ))}
        </section>
      ) : null}

      {view.chart && view.chart.points.length > 0 ? (
        <ReportChart
          title={view.chart.title}
          series={view.chart.series}
          points={view.chart.points}
          emptyMessage={`Belum ada data pada periode ${view.period.startDate} s/d ${view.period.endDate}.`}
        />
      ) : null}

      {view.tables.map((table) => (
        <Card key={table.title}>
          <CardHeader>
            <CardTitle className="text-base">{table.title}</CardTitle>
          </CardHeader>
          <CardContent>
            {table.rows.length === 0 ? (
              <EmptyState
                title="Belum ada data"
                description={table.emptyMessage ?? "Data akan tampil setelah ada transaksi pada periode ini."}
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    {table.columns.map((column) => (
                      <TableHead
                        key={column.key}
                        className={
                          column.align === "right" ||
                          column.kind === "currency" ||
                          column.kind === "number" ||
                          column.kind === "quantity"
                            ? "text-right"
                            : undefined
                        }
                      >
                        {column.label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {table.rows.map((row, rowIndex) => (
                    <TableRow key={rowIndex}>
                      {table.columns.map((column) => (
                        <TableCell
                          key={column.key}
                          className={
                            column.align === "right" ||
                            column.kind === "currency" ||
                            column.kind === "number" ||
                            column.kind === "quantity"
                              ? "text-right whitespace-nowrap tabular-nums"
                              : "whitespace-nowrap"
                          }
                        >
                          {formatReportCell(row[column.key] ?? null, column.kind)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
