import { Construction } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { PermissionCode } from "@/lib/permissions/codes";

type ModulePlaceholderProps = {
  title: string;
  description: string;
  permission: PermissionCode;
  phase: string;
};

export function ModulePlaceholder({
  title,
  description,
  permission,
  phase,
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          <Badge variant="secondary">Dalam pengembangan</Badge>
        </div>
        <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
            <Construction aria-hidden="true" className="size-5" />
          </div>
          <CardTitle>Modul ini disiapkan pada {phase}</CardTitle>
          <CardDescription>
            Fondasi autentikasi, RBAC, dan layout sudah aktif. Fitur bisnis
            modul ini akan diimplementasikan sesuai roadmap dan acceptance
            criteria PRD.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            Permission yang menjaga halaman ini:{" "}
            <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              {permission}
            </code>
          </p>
          <p>
            Akses sudah diverifikasi di server. Pengguna tanpa permission akan
            mendapat halaman 403.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
