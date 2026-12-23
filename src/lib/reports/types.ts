import type { ReportPeriod } from "@/lib/reports/period";
import type { ReportType } from "@/lib/validations/report";

export type ReportValue = string | number | null;

export type ReportColumnKind =
  | "text"
  | "currency"
  | "number"
  | "quantity"
  | "date"
  | "datetime";

export type ReportColumn = {
  key: string;
  label: string;
  align?: "left" | "right";
  kind?: ReportColumnKind;
};

export type ReportTable = {
  title: string;
  columns: ReportColumn[];
  rows: Record<string, ReportValue>[];
  emptyMessage?: string;
};

export type ReportKpiKind = "currency" | "number" | "quantity";

export type ReportKpi = {
  label: string;
  value: number | null;
  kind: ReportKpiKind;
  hint?: string;
};

export type ReportDailyPoint = {
  date: string;
  [key: string]: ReportValue;
};

export type ReportChartSeries = {
  key: string;
  label: string;
  kind: "currency" | "number";
};

export type ReportChart = {
  title: string;
  series: ReportChartSeries[];
  points: ReportDailyPoint[];
};

export type ReportFilterLabel = {
  label: string;
  value: string;
};

export type ReportView = {
  type: ReportType;
  title: string;
  period: ReportPeriod;
  generatedAt: string;
  includeFinancial: boolean;
  filters: ReportFilterLabel[];
  kpis: ReportKpi[];
  tables: ReportTable[];
  chart?: ReportChart;
};
