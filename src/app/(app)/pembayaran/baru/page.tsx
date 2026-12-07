import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { int } from "@/lib/params";
import { formatDate, formatPeriod, instantToTime } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { displayInvoiceStatus } from "@/lib/services/invoices";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, InvoiceStatusBadge, PageHeader } from "@/components/app/ui-bits";
import { PaymentForm } from "./payment-form";

export const metadata: Metadata = { title: "Catat Pembayaran" };

export default async function NewPaymentPage(props: PageProps<"/pembayaran/baru">) {
  const { today, tz } = await getPageContext();
  const sp = await props.searchParams;
  const invoiceId = int(sp, "tagihan");
  const invoice = invoiceId
    ? await prisma.invoice.findUnique({
        where: { id: invoiceId },
        include: { tenant: { select: { fullName: true } }, room: { select: { number: true } } },
      })
    : null;

  if (!invoice) {
    const open = await prisma.invoice.findMany({
      where: { status: { in: ["BELUM_DIBAYAR", "SEBAGIAN"] } },
      include: { tenant: { select: { fullName: true } }, room: { select: { number: true } } },
      orderBy: [{ dueDate: "asc" }],
      take: 100,
    });
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title="Catat Pembayaran" description="Pilih tagihan yang dibayar." back={{ href: "/pembayaran", label: "Kembali ke pembayaran" }} />
        {open.length === 0 ? (
          <EmptyState title="Tidak ada tagihan yang belum lunas" description="Semua tagihan sudah lunas." />
        ) : (
          <ul className="flex flex-col gap-3">
            {open.map((i) => (
              <li key={i.id}>
                <Link
                  href={`/pembayaran/baru?tagihan=${i.id}`}
                  className="flex flex-col gap-2 rounded-xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-primary/40 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span>
                    <span className="block text-lg font-semibold">
                      {i.tenant.fullName} · Kamar {i.room.number}
                    </span>
                    <span className="block text-muted-foreground">
                      {formatPeriod(i.period)} · jatuh tempo {formatDate(i.dueDate)}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-lg font-bold">Sisa {formatRupiah(i.totalAmount - i.amountPaid)}</span>
                    <InvoiceStatusBadge status={displayInvoiceStatus(i, today)} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const balance = invoice.totalAmount - invoice.amountPaid;
  const payable = invoice.status === "BELUM_DIBAYAR" || invoice.status === "SEBAGIAN";
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Catat Pembayaran"
        description="Catat hanya uang yang benar-benar diterima."
        back={{ href: `/tagihan/${invoice.id}`, label: "Kembali ke tagihan" }}
      />
      <Card className="mb-5">
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm text-muted-foreground">Penghuni</p>
            <p className="text-lg font-semibold">
              {invoice.tenant.fullName} · Kamar {invoice.room.number}
            </p>
            <p className="text-muted-foreground">
              Tagihan {formatPeriod(invoice.period)} ({invoice.number})
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
            <dt className="text-muted-foreground">Total tagihan</dt>
            <dd className="text-right font-semibold">{formatRupiah(invoice.totalAmount)}</dd>
            <dt className="text-muted-foreground">Sudah dibayar</dt>
            <dd className="text-right font-semibold text-success">{formatRupiah(invoice.amountPaid)}</dd>
            <dt className="text-muted-foreground">Sisa</dt>
            <dd className="text-right text-lg font-bold text-destructive">{formatRupiah(balance)}</dd>
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          {payable ? (
            <PaymentForm invoiceId={invoice.id} balance={balance} today={today} nowTime={instantToTime(new Date(), tz)} />
          ) : (
            <EmptyState
              title={invoice.status === "LUNAS" ? "Tagihan ini sudah lunas" : "Tagihan ini dibatalkan"}
              action={
                <Button asChild>
                  <Link href={`/tagihan/${invoice.id}`}>Lihat tagihan</Link>
                </Button>
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
