import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HandCoins, XCircle } from "lucide-react";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { parseId } from "@/lib/params";
import { formatDate, formatDateTime, formatPeriod, fromDbDate } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { PAYMENT_METHOD_LABEL } from "@/lib/labels";
import { displayInvoiceStatus } from "@/lib/services/invoices";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  InfoList,
  InvoiceStatusBadge,
  Money,
  PageHeader,
  ResponsiveTable,
  Section,
  StatusPill,
  DpPill
} from "@/components/app/ui-bits";
import { ConfirmAction } from "@/components/app/confirm-action";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { cancelInvoiceAction } from "@/app/actions/invoices";
import { AdjustInvoiceDialog } from "./adjust-dialog";

export const metadata: Metadata = { title: "Detail Tagihan" };

export default async function InvoiceDetailPage(props: PageProps<"/tagihan/[id]">) {
  const { settings, today, tz } = await getPageContext();
  const id = parseId((await props.params).id);
  const inv = id
    ? await prisma.invoice.findUnique({
        where: { id },
        include: {
          tenant: true,
          room: true,
          createdBy: { select: { name: true } },
          cancelledBy: { select: { name: true } },
          payments: { orderBy: { paidAt: "asc" }, include: { recordedBy: { select: { name: true } }, reversedBy: { select: { id: true } } } },
        },
      })
    : null;
  if (!inv) notFound();

  const status = displayInvoiceStatus(inv, today);
  const balance = inv.status === "BATAL" ? 0 : inv.totalAmount - inv.amountPaid;
  const open = inv.status === "BELUM_DIBAYAR" || inv.status === "SEBAGIAN";
  const cancel = cancelInvoiceAction.bind(null, inv.id);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Tagihan ${formatPeriod(inv.period)}`}
        description={`${inv.number} · ${inv.tenant.fullName} · Kamar ${inv.room.number}`}
        back={{ href: "/tagihan", label: "Kembali ke tagihan" }}
        actions={
          <>
            {open && (
              <Button asChild size="lg">
                <Link href={`/pembayaran/baru?tagihan=${inv.id}`}>
                  <HandCoins aria-hidden /> Catat Pembayaran
                </Link>
              </Button>
            )}
            {open && (
              <WhatsAppButton
                phone={inv.tenant.phone}
                reminder={{
                  tenantName: inv.tenant.fullName,
                  roomNumber: inv.room.number,
                  period: inv.period,
                  amount: balance,
                  dueDate: fromDbDate(inv.dueDate),
                  kosName: settings.kosName,
                  overdue: status === "TERLAMBAT",
                }}
              />
            )}
            {inv.status !== "BATAL" && (
              <AdjustInvoiceDialog
                invoiceId={inv.id}
                rentAmount={inv.rentAmount}
                amountPaid={inv.amountPaid}
                defaults={{
                  additionalCharges: inv.additionalCharges,
                  additionalChargesNote: inv.additionalChargesNote ?? "",
                  discount: inv.discount,
                  discountNote: inv.discountNote ?? "",
                  notes: inv.notes ?? "",
                }}
              />
            )}
            {inv.status !== "BATAL" && inv.amountPaid === 0 && (
              <ConfirmAction
                trigger={
                  <>
                    <XCircle aria-hidden /> Batalkan tagihan
                  </>
                }
                title="Batalkan tagihan ini?"
                description="Tagihan tidak dihapus, hanya ditandai dibatalkan dan tidak dihitung sebagai piutang. Setelah dibatalkan, Anda bisa membuat tagihan baru untuk bulan yang sama."
                confirmLabel="Ya, batalkan tagihan"
                danger
                reasonLabel="Alasan pembatalan"
                action={cancel}
                successMessage="Tagihan dibatalkan."
              />
            )}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
          <p className="text-base text-muted-foreground">Total tagihan</p>
          <p className="text-2xl font-bold">{formatRupiah(inv.totalAmount)}</p>
        </div>
        <div className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
          <p className="text-base text-muted-foreground">Sudah dibayar</p>
          <p className="text-2xl font-bold text-success">{formatRupiah(inv.amountPaid)}</p>
        </div>
        <div className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
          <p className="text-base text-muted-foreground">Sisa tagihan</p>
          <p className={balance > 0 ? "text-2xl font-bold text-destructive" : "text-2xl font-bold"}>{formatRupiah(balance)}</p>
          <div className="mt-2">
            <InvoiceStatusBadge status={status} />
          </div>
        </div>
      </div>

      {inv.status === "BATAL" && (
        <div className="rounded-xl bg-muted p-4 text-base">
          <p className="font-semibold">Tagihan ini dibatalkan</p>
          <p>
            {inv.cancelledAt ? formatDateTime(inv.cancelledAt, tz) : ""} oleh {inv.cancelledBy?.name ?? "-"}. Alasan:{" "}
            {inv.cancelReason ?? "-"}
          </p>
        </div>
      )}

      <Section title="Rincian Tagihan">
        <InfoList
          items={[
            { label: "Nomor tagihan", value: inv.number },
            {
              label: "Penghuni",
              value: (
                <Link href={`/penghuni/${inv.tenantId}`} className="text-primary hover:underline">
                  {inv.tenant.fullName}
                </Link>
              ),
            },
            { label: "Kamar", value: `Kamar ${inv.room.number}` },
            { label: "Periode", value: formatPeriod(inv.period) },
            { label: "Tanggal tagihan", value: formatDate(inv.invoiceDate) },
            { label: "Jatuh tempo", value: formatDate(inv.dueDate) },
            { label: "Harga sewa", value: formatRupiah(inv.rentAmount) },
            {
              label: "Biaya tambahan",
              value: `${formatRupiah(inv.additionalCharges)}${inv.additionalChargesNote ? ` (${inv.additionalChargesNote})` : ""}`,
            },
            { label: "Potongan", value: `${formatRupiah(inv.discount)}${inv.discountNote ? ` (${inv.discountNote})` : ""}` },
            { label: "Catatan", value: inv.notes ?? "-" },
            { label: "Dibuat oleh", value: inv.createdBy?.name ?? "-" },
          ]}
        />
      </Section>

      <Section title="Riwayat Pembayaran Tagihan Ini">
        <ResponsiveTable
          rows={inv.payments}
          rowKey={(p) => p.id}
          rowHref={(p) => `/pembayaran/${p.id}`}
          empty={<EmptyState title="Belum ada pembayaran" description="Tekan tombol Catat Pembayaran saat uang diterima." />}
          columns={[
            { header: "Tanggal", cell: (p) => formatDateTime(p.paidAt, tz) },
            { header: "Jumlah", cell: (p) => <Money value={p.amount} />, align: "right" },
            { header: "Cara", cell: (p) => PAYMENT_METHOD_LABEL[p.method] },
            { header: "Sisa setelahnya", cell: (p) => formatRupiah(p.balanceAfter), align: "right" },
            {
              header: "Keterangan",
              cell: (p) =>
                p.kind === "PEMBATALAN" ? (
                  <StatusPill tone="neutral">Pembatalan</StatusPill>
                ) : p.reversedBy ? (
                  <StatusPill tone="danger">Dibatalkan</StatusPill>
                ) : (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {p.receiptNumber}
                    {p.isDownPayment && <DpPill />}
                  </span>
                ),
            },
            { header: "Dicatat oleh", cell: (p) => p.recordedBy.name, hideOnMobile: true },
          ]}
        />
      </Section>
    </div>
  );
}
