import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { parseId } from "@/lib/params";
import { fromDbDate } from "@/lib/dates";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/app/ui-bits";
import { ExpenseForm } from "../../expense-form";

export const metadata: Metadata = { title: "Koreksi Pengeluaran" };

export default async function EditExpensePage(props: PageProps<"/pengeluaran/[id]/ubah">) {
  await getPageContext();
  const id = parseId((await props.params).id);
  const e = id ? await prisma.expense.findUnique({ where: { id } }) : null;
  if (!e) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Koreksi ${e.number}`} back={{ href: `/pengeluaran/${e.id}`, label: "Kembali ke detail" }} />
      <Card>
        <CardContent>
          {e.isDeleted ? (
            <EmptyState title="Pengeluaran ini sudah dihapus" description="Data yang dihapus tidak bisa dikoreksi." />
          ) : (
            <ExpenseForm
              expenseId={e.id}
              currentAttachment={e.attachmentName}
              defaults={{
                date: fromDbDate(e.date),
                category: e.category,
                description: e.description,
                amount: e.amount,
                method: e.method,
                notes: e.notes ?? "",
              }}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
