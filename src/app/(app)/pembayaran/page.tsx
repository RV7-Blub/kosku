import type { Metadata } from "next";
import Link from "next/link";
import { HandCoins } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { pageArgs, PAGE_SIZE } from "@/lib/services/common";
import { dateRangeToUtc, formatDateTime, formatPeriod, isValidDateISO } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { PAYMENT_METHOD_LABEL } from "@/lib/labels";
import { int, oneOf, str } from "@/lib/params";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  EmptyState,
  FilterBar,
  FilterField,
  Money,
  NativeSelect,
  PageHeader,
  Pagination,
  ResponsiveTable,
  StatusPill,
  DpPill
} from "@/components/app/ui-bits";

export const metadata: Metadata = { title: "Pembayaran" };

export default async function PaymentsPage(props: PageProps<"/pembayaran">) {
  const { tz } = await getPageContext();
  const sp = await props.searchParams;
  const q = str(sp, "q");
  const dariRaw = str(sp, "dari");
  const sampaiRaw = str(sp, "sampai");
  const dari = dariRaw && isValidDateISO(dariRaw) ? dariRaw : undefined;
  const sampai = sampaiRaw && isValidDateISO(sampaiRaw) ? sampaiRaw : undefined;
  const metode = oneOf(sp, "metode", ["TUNAI", "TRANSFER", "LAINNYA"] as const);
  const { skip, take, page } = pageArgs(int(sp, "halaman"));

  const range = dari || sampai ? dateRangeToUtc(dari ?? "2000-01-01", sampai ?? "2100-12-31", tz) : null;
  const where: Prisma.PaymentWhereInput = {
    ...(range ? { paidAt: { gte: range.gte, lt: range.lt } } : {}),
    ...(metode ? { method: metode } : {}),
    ...(q
      ? {
          OR: [
            { receiptNumber: { contains: q, mode: "insensitive" } },
            { transactionNumber: { contains: q, mode: "insensitive" } },
            { tenant: { fullName: { contains: q, mode: "insensitive" } } },
            { invoice: { room: { number: { contains: q, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };
  const [payments, total, sum] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: {
        tenant: { select: { fullName: true } },
        invoice: { select: { period: true, room: { select: { number: true } } } },
        reversedBy: { select: { id: true } },
      },
      orderBy: { paidAt: "desc" },
      skip,
      take,
    }),
    prisma.payment.count({ where }),
    prisma.payment.aggregate({ where, _sum: { amount: true } }),
  ]);

  return (
    <>
      <PageHeader
        title="Pembayaran & Kwitansi"
        description="Semua uang yang diterima. Cari kwitansi berdasarkan nama, tanggal, atau nomor kwitansi."
        actions={
          <Button asChild size="lg">
            <Link href="/pembayaran/baru">
              <HandCoins aria-hidden /> Catat Pembayaran
            </Link>
          </Button>
        }
      />
      <FilterBar resetHref="/pembayaran">
        <FilterField label="Cari nama / no. kwitansi / kamar" className="sm:flex-1">
          <Input name="q" defaultValue={q} placeholder="Contoh: KW/202612 atau Siti" />
        </FilterField>
        <FilterField label="Dari tanggal">
          <Input type="date" name="dari" defaultValue={dari} />
        </FilterField>
        <FilterField label="Sampai tanggal">
          <Input type="date" name="sampai" defaultValue={sampai} />
        </FilterField>
        <FilterField label="Cara bayar">
          <NativeSelect name="metode" defaultValue={metode ?? ""}>
            <option value="">Semua</option>
            {Object.entries(PAYMENT_METHOD_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </FilterField>
      </FilterBar>

      <div className="mb-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <p className="text-sm text-muted-foreground">Total uang diterima (sesuai filter, sudah dikurangi pembatalan)</p>
        <p className="text-2xl font-bold text-success">{formatRupiah(Number(sum._sum.amount ?? 0))}</p>
      </div>

      <ResponsiveTable
        rows={payments}
        rowKey={(p) => p.id}
        rowHref={(p) => `/pembayaran/${p.id}`}
        empty={<EmptyState title="Belum ada pembayaran" description={q || dari || sampai ? "Coba ubah filter pencarian." : undefined} />}
        columns={[
          { header: "Penghuni", cell: (p) => `${p.tenant.fullName} · Kmr ${p.invoice.room.number}` },
          { header: "Tanggal", cell: (p) => formatDateTime(p.paidAt, tz) },
          { header: "Periode", cell: (p) => formatPeriod(p.invoice.period) },
          { header: "Jumlah", cell: (p) => <Money value={p.amount} className="font-semibold" />, align: "right" },
          { header: "Cara", cell: (p) => PAYMENT_METHOD_LABEL[p.method], hideOnMobile: true },
          {
            header: "Kwitansi",
            cell: (p) =>
              p.kind === "PEMBATALAN" ? (
                <StatusPill tone="neutral">Pembatalan</StatusPill>
              ) : p.reversedBy ? (
                <span>
                  {p.receiptNumber} <StatusPill tone="danger">Dibatalkan</StatusPill>
                </span>
              ) : (
                <span className="inline-flex flex-wrap items-center gap-2">
                  {p.receiptNumber}
                  {p.isDownPayment && <DpPill />}
                </span>
              ),
          },
        ]}
      />
      <Pagination page={page} total={total} pageSize={PAGE_SIZE} basePath="/pembayaran" params={{ q, dari, sampai, metode }} />
    </>
  );
}
