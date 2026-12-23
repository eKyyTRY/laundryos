import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { QrScannerForm } from "@/features/scan/components/qr-scanner-form";
import { requirePagePermission } from "@/lib/auth/guards";

export const metadata: Metadata = {
  title: "Scan QR",
};

export default async function ScanPage() {
  await requirePagePermission("qr.scan");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scan QR"
        description="Pindai QR pesanan atau tempel token/tautan QR untuk membuka detail pesanan."
      />

      <Card className="max-w-xl">
        <CardContent>
          <QrScannerForm />
        </CardContent>
      </Card>
    </div>
  );
}
