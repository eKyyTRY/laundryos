"use client";

import { CircleAlert, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-svh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-4 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-xl bg-danger-soft text-danger-soft-foreground">
          <CircleAlert aria-hidden="true" className="size-7" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Terjadi kendala
          </h1>
          <p className="text-sm text-muted-foreground">
            Halaman gagal dimuat. Coba lagi beberapa saat lagi. Jika masalah
            berlanjut, hubungi owner.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button type="button" onClick={reset}>
            <RotateCcw aria-hidden="true" />
            Coba lagi
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">Kembali ke dasbor</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
