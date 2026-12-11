import type { Metadata } from "next";
import Link from "next/link";
import { FilePlus2, FileStack } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { pageArgs, PAGE_SIZE } from "@/lib/services/common";
import { displayInvoiceStatus } from "@/lib/services/invoices";
import { addMonths, formatDate, formatPeriod, fromDbDate, isValidPeriod, periodOf, toDbDate } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { int, oneOf, str } from "@/lib/params";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  EmptyState,
  FilterBar,
  FilterField,
  InvoiceStatusBadge,
  NativeSelect,
  PageHeader,
  Pagination,
  ResponsiveTable,
} from "@/components/app/ui-bits";
import { WhatsAppButton } from "@/components/app/whatsapp-button";

export const metadata: Metadata = { title: "Tagihan Sewa" };

const STATUS_FILTERS = ["belum-lunas", "belum-dibayar", "sebagian", "terlambat", "lunas", "batal"] as const;
const STATUS_LABEL: Record<(typeof STATUS_FILTERS)[number], string> = {
  "belum-lunas": "Belum lunas (semua)",
  "belum-dibayar": "Belum dibayar",
  sebagian: "Dibayar sebagian",
  terlambat: "Terlambat",
  lunas: "Lunas",
  batal: "Dibatalkan",
};

export default async function InvoicesPage(props: PageProps<"/tagihan">) {
  const { settings, today } = await getPageContext();
  const sp = await props.searchParams;
  const q = str(sp, "q");
  const periodParam = str(sp, "periode");
  const period = periodParam && isValidPeriod(periodParam) ? periodParam : undefined;
  const status = oneOf(sp, "status", STATUS_FILTERS);
  const { skip, take, page } = pageArgs(int(sp, "halaman"));
  const todayDate = toDbDate(today);

  const statusWhere: Prisma.InvoiceWhereInput =
    status === "belum-lunas"
      ? { status: { in: ["BELUM_DIBAYAR", "SEBAGIAN"] } }
      : status === "belum-dibayar"
        ? { status: "BELUM_DIBAYAR" }
        : status === "sebagian"
          ? { status: "SEBAGIAN" }
          : status === "terlambat"
            ? { status: { in: ["BELUM_DIBAYAR", "SEBAGIAN"] }, dueDate: { lt: todayDate } }
            : status === "lunas"
              ? { status: "LUNAS" }
              : status === "batal"
                ? { status: "BATAL" }
                : // Tanpa filter status: tagihan yang dibatalkan disembunyikan supaya daftar
                  // tidak penuh tagihan salah buat. Tetap bisa dilihat lewat filter "Dibatalkan".
                  { status: { not: "BATAL" } };

  const where: Prisma.InvoiceWhereInput = {
    ...statusWhere,
    ...(period ? { period } : {}),
    ...(q
      ? {
          OR: [
            { number: { contains: q, mode: "insensitive" } },
            { tenant: { fullName: { contains: q, mode: "insensitive" } } },
            { room: { number: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [invoices, total, sums] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: { tenant: { select: { fullName: true, phone: true } }, room: { select: { number: true } } },
      orderBy: [{ period: "desc" }, { dueDate: "asc" }, { id: "asc" }],
      skip,
      take,
    }),
    prisma.invoice.count({ where }),
    prisma.invoice.aggregate({ where: { ...where, status: where.status ?? { not: "BATAL" } }, _sum: { totalAmount: true, amountPaid: true } }),
  ]);
  const totalBilled = Number(sums._sum.totalAmount ?? 0);
  const totalPaid = Number(sums._sum.amountPaid ?? 0);

  const nowPeriod = periodOf(today);
  const periodOptions = Array.from({ length: 15 }, (_, i) => addMonths(nowPeriod, 2 - i));

  return (
    <>
      <PageHeader
        title="Tagihan Sewa"
        description="Tagihan bulanan penghuni. Tagihan yang belum dibayar BUKAN pemasukan."
        actions={
          <>
            <Button asChild size="lg">
              <Link href="/tagihan/buat-bulanan">
                <FileStack aria-hidden /> Buat Tagihan Bulanan
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/tagihan/buat">
                <FilePlus2 aria-hidden /> Tagihan Manual
              </Link>
            </Button>
          </>
        }
      />
      <FilterBar resetHref="/tagihan">
        <FilterField label="Cari nama / kamar / no. tagihan" className="sm:flex-1">
          <Input name="q" defaultValue={q} placeholder="Contoh: Siti atau 101" />
        </FilterField>
        <FilterField label="Bulan tagihan">
          <NativeSelect name="periode" defaultValue={period ?? ""}>
            <option value="">Semua bulan</option>
            {periodOptions.map((p) => (
              <option key={p} value={p}>
                {formatPeriod(p)}
              </option>
            ))}
          </NativeSelect>
        </FilterField>
        <FilterField label="Status pembayaran">
          {/* key: pilihan ikut berganti saat status di URL berubah lewat link di halaman ini */}
          <NativeSelect key={status ?? "semua"} name="status" defaultValue={status ?? ""}>
            <option value="">Semua (tanpa yang dibatalkan)</option>
            {STATUS_FILTERS.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </NativeSelect>
        </FilterField>
      </FilterBar>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <p className="text-sm text-muted-foreground">Jumlah tagihan</p>
          <p className="text-xl font-bold">{total}</p>
        </div>
        <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <p className="text-sm text-muted-foreground">Sudah dibayar</p>
          <p className="text-xl font-bold text-success">{formatRupiah(totalPaid)}</p>
        </div>
        <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <p className="text-sm text-muted-foreground">Sisa belum dibayar</p>
          <p className="text-xl font-bold text-destructive">{formatRupiah(status === "batal" ? 0 : totalBilled - totalPaid)}</p>
        </div>
      </div>

      {!status && (
        <p className="mb-4 text-sm text-muted-foreground">
          Tagihan yang dibatalkan tidak ditampilkan di sini.{" "}
          <Link
            href={`/tagihan?${new URLSearchParams({ ...(q ? { q } : {}), ...(period ? { periode: period } : {}), status: "batal" })}`}
            className="font-medium text-primary underline underline-offset-4"
          >
            Lihat yang dibatalkan
          </Link>
        </p>
      )}

      <ResponsiveTable
        rows={invoices}
        rowKey={(i) => i.id}
        rowHref={(i) => `/tagihan/${i.id}`}
        empty={
          <EmptyState
            title="Tidak ada tagihan"
            description={period || status || q ? "Coba ubah filter pencarian." : "Buat tagihan bulanan untuk penghuni aktif."}
            action={
              <Button asChild>
                <Link href="/tagihan/buat-bulanan">Buat tagihan bulanan</Link>
              </Button>
            }
          />
        }
        columns={[
          { header: "Penghuni", cell: (i) => `${i.tenant.fullName} · Kmr ${i.room.number}` },
          { header: "Periode", cell: (i) => formatPeriod(i.period) },
          { header: "Jatuh tempo", cell: (i) => formatDate(i.dueDate) },
          { header: "Total", cell: (i) => formatRupiah(i.totalAmount), align: "right" },
          { header: "Sisa", cell: (i) => formatRupiah(i.status === "BATAL" ? 0 : i.totalAmount - i.amountPaid), align: "right" },
          { header: "Status", cell: (i) => <InvoiceStatusBadge status={displayInvoiceStatus(i, today)} /> },
          {
            header: "Aksi",
            cell: (i) =>
              i.status === "BELUM_DIBAYAR" || i.status === "SEBAGIAN" ? (
                <div className="flex flex-wrap justify-end gap-2 md:justify-start">
                  <Button asChild size="sm">
                    <Link href={`/pembayaran/baru?tagihan=${i.id}`}>Bayar</Link>
                  </Button>
                  <WhatsAppButton
                    size="sm"
                    phone={i.tenant.phone}
                    reminder={{
                      tenantName: i.tenant.fullName,
                      roomNumber: i.room.number,
                      period: i.period,
                      amount: i.totalAmount - i.amountPaid,
                      dueDate: fromDbDate(i.dueDate),
                      kosName: settings.kosName,
                      overdue: fromDbDate(i.dueDate) < today,
                    }}
                  />
                </div>
              ) : (
                <span className="text-muted-foreground">-</span>
              ),
          },
        ]}
      />
      <Pagination page={page} total={total} pageSize={PAGE_SIZE} basePath="/tagihan" params={{ q, periode: period, status }} />
    </>
  );
}
