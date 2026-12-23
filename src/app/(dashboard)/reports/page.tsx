import { AlertTriangle, Filter } from "lucide-react";
import type { Metadata } from "next";
import { forbidden, notFound } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ReportFilters } from "@/features/reports/components/report-filters";
import { ReportView } from "@/features/reports/components/report-view";
import { requirePagePermission } from "@/lib/auth/guards";
import { isAppError } from "@/lib/errors";
import { resolveReportPeriod } from "@/lib/reports/period";
import type { ReportView as ReportViewData } from "@/lib/reports/types";
import { formatDateTime } from "@/lib/utils/format";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import {
  allowedReportTypes,
  getReportView,
  reportPermissionFor,
} from "@/services/report.service";
import {
  reportQuerySchema,
  reportTypeSchema,
  type ReportType,
} from "@/lib/validations/report";

export const metadata: Metadata = {
  title: "Laporan",
};

type ReportsPageProps = {
  searchParams: Promise<RawSearchParams>;
};

export default async function ReportsPage({ searchParams }: ReportsPageProps) {
  const context = await requirePagePermission("reports.operational.view");
  const search = toSearchRecord(await searchParams);
  const allowedTypes = allowedReportTypes(context);
  if (allowedTypes.length === 0) {
    forbidden();
  }

  let type: ReportType = "orders";
  if (search.jenis) {
    const parsedType = reportTypeSchema.safeParse(search.jenis);
    if (!parsedType.success) {
      notFound();
    }
    if (!context.permissions.has(reportPermissionFor(parsedType.data))) {
      forbidden();
    }
    type = parsedType.data;
  } else if (!allowedTypes.includes(type)) {
    type = allowedTypes[0];
  }

  const parsedQuery = reportQuerySchema.safeParse(search);
  const queryInput = parsedQuery.success ? parsedQuery.data : {};

  let view: ReportViewData | null = null;
  let errorMessage: string | null = null;
  try {
    view = await getReportView(type, queryInput, context);
  } catch (error) {
    if (isAppError(error) && error.httpStatus === 400) {
      errorMessage = error.message;
    } else {
      throw error;
    }
  }

  const period = view?.period ?? resolveReportPeriod(queryInput);
  const canExport = context.permissions.has("reports.export");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Laporan"
        description="Laporan operasional dan keuangan dengan filter periode Asia/Jakarta serta ekspor PDF dan XLSX."
      />

      <ReportFilters
        type={type}
        allowedTypes={allowedTypes}
        values={{
          start_date: queryInput.start_date,
          end_date: queryInput.end_date,
          status: queryInput.status,
          payment_status: queryInput.payment_status,
          service_id: queryInput.service_id,
          employee_id: queryInput.employee_id,
        }}
        period={period}
        canExport={canExport}
      />

      {errorMessage ? (
        <Alert variant="destructive">
          <AlertTriangle aria-hidden="true" />
          <AlertTitle>Periode tidak valid</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      {view ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Filter aria-hidden="true" className="size-3.5" />
            {view.filters.map((filter) => (
              <Badge key={filter.label} variant="outline" className="font-normal">
                {filter.label}: {filter.value}
              </Badge>
            ))}
            <span className="ml-auto">
              Dibuat {formatDateTime(view.generatedAt)}
            </span>
          </div>
          <ReportView view={view} />
        </>
      ) : null}
    </div>
  );
}
