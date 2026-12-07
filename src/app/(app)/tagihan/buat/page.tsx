import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { addMonths, periodOf } from "@/lib/dates";
import { int } from "@/lib/params";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/app/ui-bits";
import { ManualInvoiceForm } from "./manual-invoice-form";

export const metadata: Metadata = { title: "Buat Tagihan Manual" };

export default async function ManualInvoicePage(props: PageProps<"/tagihan/buat">) {
  const { today } = await getPageContext();
  const sp = await props.searchParams;
  const tenants = await prisma.tenant.findMany({
    orderBy: [{ status: "asc" }, { fullName: "asc" }],
    select: { id: true, fullName: true, status: true, room: { select: { number: true } } },
  });
  const now = periodOf(today);
  const periods = Array.from({ length: 16 }, (_, i) => addMonths(now, 3 - i));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Buat Tagihan Manual"
        description="Untuk satu penghuni dan satu bulan, misalnya dengan biaya tambahan atau potongan."
        back={{ href: "/tagihan", label: "Kembali ke tagihan" }}
      />
      <Card>
        <CardContent>
          <ManualInvoiceForm
            tenants={tenants.map((t) => ({
              id: t.id,
              label: `${t.fullName}${t.room ? ` · Kamar ${t.room.number}` : ""}${t.status === "KELUAR" ? " (sudah keluar)" : ""}`,
            }))}
            periods={periods}
            defaultPeriod={now}
            defaultTenantId={int(sp, "penghuni")}
          />
        </CardContent>
      </Card>
    </div>
  );
}
