import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ExpenseForm } from "@/features/finance/components/expense-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { toJakartaDateInput } from "@/lib/utils/date";
import { listExpenseCategories } from "@/services/expense.service";

export const metadata: Metadata = {
  title: "Catat pengeluaran",
};

export default async function NewExpensePage() {
  const context = await requirePagePermission("expenses.create");
  const categories = await listExpenseCategories(context);
  const idempotencyKey = randomUUID();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Catat pengeluaran"
        description="Pengeluaran operasional yang tercatat akan masuk laporan keuangan."
        actions={
          <Button asChild variant="outline">
            <Link href="/finance/expenses">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Data pengeluaran</CardTitle>
          <CardDescription>
            Tanggal pengeluaran mengikuti tanggal lokal bisnis.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ExpenseForm
            categories={categories}
            idempotencyKey={idempotencyKey}
            defaultDate={toJakartaDateInput(new Date())}
          />
        </CardContent>
      </Card>
    </div>
  );
}
