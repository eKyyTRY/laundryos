import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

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
import { handlePageNotFound } from "@/lib/utils/page-error";
import {
  getExpense,
  listExpenseCategories,
} from "@/services/expense.service";

export const metadata: Metadata = {
  title: "Edit pengeluaran",
};

type EditExpensePageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditExpensePage({
  params,
}: EditExpensePageProps) {
  const { id } = await params;
  const context = await requirePagePermission("expenses.manage");
  const [expense, categories] = await Promise.all([
    getExpense(id, context).catch((error) => handlePageNotFound(error)),
    listExpenseCategories(context),
  ]);
  if (expense.status === "CANCELLED") notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Edit pengeluaran"
        description="Perubahan pengeluaran tercatat di audit log."
        actions={
          <Button asChild variant="outline">
            <Link href={`/finance/expenses/${expense.id}`}>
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
            Pengeluaran yang sudah dibatalkan tidak dapat diubah.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ExpenseForm
            categories={categories}
            expense={expense}
            defaultDate={expense.expense_date}
          />
        </CardContent>
      </Card>
    </div>
  );
}
