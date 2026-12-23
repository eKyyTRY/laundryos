"use client";

import { BarChart3 } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ReportChartSeries } from "@/lib/reports/types";
import {
  formatCurrency,
  formatDate,
  formatQuantity,
} from "@/lib/utils/format";

type ChartPoint = {
  date: string;
  [key: string]: string | number | null;
};

type ReportChartProps = {
  title: string;
  series: ReportChartSeries[];
  points: ChartPoint[];
  emptyMessage?: string;
};

const COLORS = [
  "var(--primary)",
  "var(--info)",
  "var(--warning)",
  "var(--danger)",
  "var(--accent)",
];

function formatAxisTick(value: number, kind: "currency" | "number"): string {
  if (kind === "currency") {
    const compact = new Intl.NumberFormat("id-ID", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
    return `Rp ${compact}`;
  }
  return new Intl.NumberFormat("id-ID", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function formatTooltipValue(
  value: number,
  kind: "currency" | "number",
  seriesKey: string,
): string {
  if (seriesKey === "total_quantity" || seriesKey === "quantity") {
    return formatQuantity(value);
  }
  if (kind === "currency") return formatCurrency(value);
  return new Intl.NumberFormat("id-ID").format(value);
}

function shortDate(value: string): string {
  const date = new Date(`${value}T12:00:00+07:00`);
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
  }).format(date);
}

function hasAnyValue(points: ChartPoint[], series: ReportChartSeries[]): boolean {
  return points.some((point) =>
    series.some((item) => {
      const value = point[item.key];
      return typeof value === "number" && value !== 0;
    }),
  );
}

export function ReportChart({
  title,
  series,
  points,
  emptyMessage = "Belum ada data pada periode ini.",
}: ReportChartProps) {
  const hasData = points.length > 0 && hasAnyValue(points, series);
  const primaryKind = series[0]?.kind ?? "number";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!hasData ? (
          <EmptyState
            icon={BarChart3}
            title="Grafik belum tersedia"
            description={emptyMessage}
          />
        ) : (
          <>
            <figure aria-label={title} className="w-full">
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={points}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="date"
                      tickFormatter={shortDate}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      tickLine={false}
                      axisLine={{ stroke: "var(--border)" }}
                      minTickGap={24}
                    />
                    <YAxis
                      tickFormatter={(value: number) =>
                        formatAxisTick(value, primaryKind)
                      }
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      tickLine={false}
                      axisLine={false}
                      width={72}
                    />
                    <Tooltip
                      labelFormatter={(label) => formatDate(`${String(label)}T12:00:00+07:00`)}
                      formatter={(value, name, item) => {
                        const key = String(item?.dataKey ?? "");
                        const meta = series.find((entry) => entry.key === key);
                        const numeric = typeof value === "number" ? value : Number(value ?? 0);
                        return [
                          formatTooltipValue(numeric, meta?.kind ?? "number", key),
                          meta?.label ?? String(name),
                        ];
                      }}
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        borderRadius: 8,
                        fontSize: 12,
                        color: "var(--foreground)",
                      }}
                    />
                    {series.length > 1 ? (
                      <Legend
                        wrapperStyle={{ fontSize: 12, color: "var(--foreground)" }}
                      />
                    ) : null}
                    {series.map((item, index) => (
                      <Line
                        key={item.key}
                        type="monotone"
                        dataKey={item.key}
                        name={item.label}
                        stroke={COLORS[index % COLORS.length]}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4 }}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </figure>

            <details className="rounded-lg border border-border bg-surface-muted/40 px-3 py-2 text-sm">
              <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                Lihat data tabel
              </summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th className="px-2 py-1.5 font-medium">Tanggal</th>
                      {series.map((item) => (
                        <th
                          key={item.key}
                          className="px-2 py-1.5 text-right font-medium"
                        >
                          {item.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {points.map((point) => (
                      <tr key={point.date} className="border-b border-border/60 last:border-0">
                        <td className="px-2 py-1.5 whitespace-nowrap">
                          {formatDate(`${point.date}T12:00:00+07:00`)}
                        </td>
                        {series.map((item) => {
                          const value = point[item.key];
                          return (
                            <td
                              key={item.key}
                              className="px-2 py-1.5 text-right tabular-nums"
                            >
                              {typeof value === "number"
                                ? formatTooltipValue(value, item.kind, item.key)
                                : "—"}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </CardContent>
    </Card>
  );
}
