import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Printer, Undo2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { parseId, str } from "@/lib/params";
import { formatDateTime, formatPeriod } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { PAYMENT_METHOD_LABEL, paymentKindLabel } from "@/lib/labels";
import { getReceipt } from "@/lib/services/payments";
import { Button } from "@/components/ui/button";
import { InfoList, Money, PageHeader, Section, StatusPill } from "@/components/app/ui-bits";
import { ConfirmAction } from "@/components/app/confirm-action";
import { ReceiptDocument } from "@/components/app/receipt";
import { reversePaymentAction } from "@/app/actions/payments";

export const metadata: Metadata = { title: "Detail Pembayaran" };

export default async function PaymentDetailPage(props: PageProps<"/pembayaran/[id]">) {
  const { settings, tz } = await getPageContext();
  const id = parseId((await props.params).id);
  const sp = await props.searchParams;
  const p = id
    ? await prisma.payment.findUnique({
        where: { id },
        include: {
          tenant: { select: { id: true, fullName: true } },
          invoice: { select: { id: true, number: true, period: true, room: { select: { number: true } } } },
          recordedBy: { select: { name: true } },
          reversalOf: { select: { id: true, transactionNumber: true, receiptNumber: true } },
          reversedBy: { select: { id: true, transactionNumber: true, paidAt: true, notes: true } },
        },
      })
    : null;
  if (!p) notFound();

  const receipt = p.kind === "PEMBAYARAN" ? await getReceipt(prisma, p.id) : null;
  const isNew = str(sp, "baru") === "1";
  const reverse = reversePaymentAction.bind(null, p.id);
  const logoUrl = settings.logoPath ? `/api/berkas/logo?v=${settings.updatedAt.getTime()}` : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={p.kind === "PEMBATALAN" ? "Transaksi Pembatalan" : `${p.isDownPayment ? "DP / Uang Muka" : "Pembayaran"} ${formatRupiah(p.amount)}`}
        description={`${p.transactionNumber} · ${p.tenant.fullName} · ${formatDateTime(p.paidAt, tz)}`}
        back={{ href: "/pembayaran", label: "Kembali ke daftar pembayaran" }}
        actions={
          <>
            {receipt && (
              <Button asChild size="lg">
                <Link href={`/kwitansi/${p.id}`} target="_blank">
                  <Printer aria-hidden /> Cetak kwitansi
                </Link>
              </Button>
            )}
            {receipt && (
              <Button asChild size="lg" variant="outline">
                <a href={`/api/kwitansi/${p.id}/pdf`}>
                  <Download aria-hidden /> Unduh PDF
                </a>
              </Button>
            )}
            {p.kind === "PEMBAYARAN" && !p.reversedBy && (
              <ConfirmAction
                trigger={
                  <>
                    <Undo2 aria-hidden /> Batalkan pembayaran
                  </>
                }
                title="Batalkan pembayaran ini?"
                description={
                  <>
                    Transaksi asli <b>tidak dihapus</b>. Sistem membuat transaksi pembatalan sebesar{" "}
                    <b>-{formatRupiah(p.amount)}</b> dan sisa tagihan dihitung ulang. Gunakan bila uang ternyata tidak diterima
                    atau nominal salah dicatat.
                  </>
                }
                confirmLabel="Ya, batalkan pembayaran"
                danger
                reasonLabel="Alasan pembatalan"
                action={reverse}
                successMessage="Pembayaran dibatalkan dan sisa tagihan sudah dihitung ulang."
              />
            )}
          </>
        }
      />

      {isNew && receipt && (
        <div className="rounded-xl bg-success-soft p-4 text-base ring-1 ring-success/20">
          <p className="text-lg font-semibold text-success">Pembayaran berhasil dicatat.</p>
          <p>Silakan cetak atau unduh kwitansi untuk diberikan kepada penghuni.</p>
        </div>
      )}

      <Section title="Rincian Transaksi">
        <InfoList
          items={[
            { label: "Jenis", value: p.kind === "PEMBATALAN" ? <StatusPill tone="neutral">{paymentKindLabel(p)}</StatusPill> : paymentKindLabel(p) },
            { label: "Jumlah", value: <Money value={p.amount} className="text-lg font-bold" /> },
            { label: "No. transaksi", value: p.transactionNumber },
            { label: "No. kwitansi", value: p.receiptNumber ?? "-" },
            {
              label: "Penghuni",
              value: (
                <Link href={`/penghuni/${p.tenant.id}`} className="text-primary hover:underline">
                  {p.tenant.fullName}
                </Link>
              ),
            },
            {
              label: "Tagihan",
              value: (
                <Link href={`/tagihan/${p.invoice.id}`} className="text-primary hover:underline">
                  {formatPeriod(p.invoice.period)} · Kamar {p.invoice.room.number} ({p.invoice.number})
                </Link>
              ),
            },
            { label: "Waktu", value: formatDateTime(p.paidAt, tz) },
            { label: "Cara", value: PAYMENT_METHOD_LABEL[p.method] },
            { label: "Sisa tagihan setelah transaksi", value: formatRupiah(p.balanceAfter) },
            { label: "Dicatat oleh", value: `${p.recordedBy.name} (${formatDateTime(p.createdAt, tz)})` },
            { label: p.kind === "PEMBATALAN" ? "Alasan" : "Catatan", value: p.notes ?? "-" },
            ...(p.reversalOf
              ? [
                  {
                    label: "Membatalkan transaksi",
                    value: (
                      <Link href={`/pembayaran/${p.reversalOf.id}`} className="text-primary hover:underline">
                        {p.reversalOf.transactionNumber} ({p.reversalOf.receiptNumber})
                      </Link>
                    ),
                  },
                ]
              : []),
            ...(p.reversedBy
              ? [
                  {
                    label: "Status",
                    value: (
                      <Link href={`/pembayaran/${p.reversedBy.id}`} className="font-semibold text-destructive hover:underline">
                        Dibatalkan {formatDateTime(p.reversedBy.paidAt, tz)} — {p.reversedBy.notes}
                      </Link>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Section>

      {receipt && (
        <Section title="Pratinjau Kwitansi" description="Cetak ulang tidak membuat transaksi baru.">
          <div className="overflow-x-auto rounded-xl ring-1 ring-foreground/10">
            <ReceiptDocument data={receipt} settings={settings} tz={tz} logoUrl={logoUrl} />
          </div>
        </Section>
      )}
    </div>
  );
}
