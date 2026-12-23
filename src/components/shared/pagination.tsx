import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { PaginationMeta } from "@/lib/pagination";

type PaginationProps = {
  meta: PaginationMeta;
  basePath: string;
  searchParams: Record<string, string | undefined>;
};

function buildHref(
  basePath: string,
  searchParams: Record<string, string | undefined>,
  page: number,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value && key !== "page") params.set(key, value);
  }
  params.set("page", String(page));
  return `${basePath}?${params.toString()}`;
}

export function Pagination({ meta, basePath, searchParams }: PaginationProps) {
  if (meta.total_pages <= 1) {
    return (
      <p className="text-sm text-muted-foreground">
        {meta.total} data
      </p>
    );
  }

  const hasPrev = meta.page > 1;
  const hasNext = meta.page < meta.total_pages;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        Halaman {meta.page} dari {meta.total_pages} · {meta.total} data
      </p>
      <div className="flex items-center gap-2">
        {hasPrev ? (
          <Button asChild variant="outline" size="sm">
            <Link
              href={buildHref(basePath, searchParams, meta.page - 1)}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft aria-hidden="true" />
              Sebelumnya
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            <ChevronLeft aria-hidden="true" />
            Sebelumnya
          </Button>
        )}
        {hasNext ? (
          <Button asChild variant="outline" size="sm">
            <Link
              href={buildHref(basePath, searchParams, meta.page + 1)}
              aria-label="Halaman berikutnya"
            >
              Berikutnya
              <ChevronRight aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Berikutnya
            <ChevronRight aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}
