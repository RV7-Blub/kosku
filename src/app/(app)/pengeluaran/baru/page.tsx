import type { Metadata } from "next";
import { getPageContext } from "@/lib/page-context";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/app/ui-bits";
import { ExpenseForm } from "../expense-form";

export const metadata: Metadata = { title: "Catat Pengeluaran" };

export default async function NewExpensePage() {
  const { today } = await getPageContext();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Catat Pengeluaran" back={{ href: "/pengeluaran", label: "Kembali ke pengeluaran" }} />
      <Card>
        <CardContent>
          <ExpenseForm
            defaults={{
              date: today,
              category: "LISTRIK",
              description: "",
              amount: undefined as unknown as number,
              method: "TUNAI",
              notes: "",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
