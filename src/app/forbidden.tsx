import { ShieldX } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <div className="flex min-h-svh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-4 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-xl bg-danger-soft text-danger-soft-foreground">
          <ShieldX aria-hidden="true" className="size-7" />
        </div>
        <div className="space-y-1.5">
          <p className="font-mono text-xs font-medium text-muted-foreground">
            403
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Anda tidak memiliki akses
          </h1>
          <p className="text-sm text-muted-foreground">
            Halaman ini memerlukan izin yang belum dimiliki akun Anda. Hubungi
            owner jika Anda membutuhkan akses.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard">Kembali ke dasbor</Link>
        </Button>
      </div>
    </div>
  );
}
