import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { addMonths, periodOf } from "@/lib/dates";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/app/ui-bits";
import { GenerateForm } from "./generate-form";

export const metadata: Metadata = { title: "Buat Tagihan Bulanan" };

export default async function GenerateInvoicesPage() {
  const { today } = await getPageContext();
  const now = periodOf(today);
  const periods = [addMonths(now, 1), now, addMonths(now, -1), addMonths(now, -2), addMonths(now, -3)];
  const activeTenants = await prisma.tenant.count({ where: { status: "AKTIF" } });
  const existing = await prisma.invoice.groupBy({
    by: ["period"],
    where: { period: { in: periods }, status: { not: "BATAL" } },
    _count: { _all: true },
  });
  const counts = Object.fromEntries(existing.map((e) => [e.period, e._count._all]));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Buat Tagihan Bulanan"
        description="Membuat tagihan sewa untuk semua penghuni aktif sekaligus."
        back={{ href: "/tagihan", label: "Kembali ke tagihan" }}
      />
      <Card>
        <CardContent>
          <GenerateForm periods={periods} defaultPeriod={now} counts={counts} activeTenants={activeTenants} />
        </CardContent>
      </Card>
    </div>
  );
}
