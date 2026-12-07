import type { Metadata } from "next";
import Link from "next/link";
import { Paperclip, Plus } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { pageArgs, PAGE_SIZE } from "@/lib/services/common";
import { formatDate, isValidDateISO, toDbDate } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { EXPENSE_CATEGORY_LABEL, PAYMENT_METHOD_LABEL, type ExpenseCategoryValue } from "@/lib/labels";
import { int, oneOf, str } from "@/lib/params";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  EmptyState,
  FilterBar,
  FilterField,
  NativeSelect,
  PageHeader,
  Pagination,
  ResponsiveTable,
  StatusPill,
} from "@/components/app/ui-bits";

export const metadata: Metadata = { title: "Pengeluaran" };

const CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategoryValue[];

export default async function ExpensesPage(props: PageProps<"/pengeluaran">) {
  await getPageContext();
  const sp = await props.searchParams;
  const q = str(sp, "q");
  const dariRaw = str(sp, "dari");
  const sampaiRaw = str(sp, "sampai");
  const dari = dariRaw && isValidDateISO(dariRaw) ? dariRaw : undefined;
  const sampai = sampaiRaw && isValidDateISO(sampaiRaw) ? sampaiRaw : undefined;
  const kategori = oneOf(sp, "kategori", CATEGORIES);
  const showDeleted = str(sp, "terhapus") === "1";
  const { skip, take, page } = pageArgs(int(sp, "halaman"));

  const where: Prisma.ExpenseWhereInput = {
    ...(showDeleted ? {} : { isDeleted: false }),
    ...(kategori ? { category: kategori } : {}),
    ...(dari || sampai
      ? { date: { ...(dari ? { gte: toDbDate(dari) } : {}), ...(sampai ? { lte: toDbDate(sampai) } : {}) } }
      : {}),
    ...(q
      ? {
          OR: [
            { description: { contains: q, mode: "insensitive" } },
            { notes: { contains: q, mode: "insensitive" } },
            { number: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [expenses, total, sum] = await Promise.all([
    prisma.expense.findMany({ where, orderBy: [{ date: "desc" }, { id: "desc" }], skip, take }),
    prisma.expense.count({ where }),
    prisma.expense.aggregate({ where: { ...where, isDeleted: false }, _sum: { amount: true } }),
  ]);

  return (
    <>
      <PageHeader
        title="Pengeluaran"
        description="Catatan biaya operasional kos."
        actions={
          <Button asChild size="lg">
            <Link href="/pengeluaran/baru">
              <Plus aria-hidden /> Catat Pengeluaran
            </Link>
          </Button>
        }
      />
      <FilterBar resetHref="/pengeluaran">
        <FilterField label="Cari keterangan" className="sm:flex-1">
          <Input name="q" defaultValue={q} placeholder="Contoh: listrik" />
        </FilterField>
        <FilterField label="Dari tanggal">
          <Input type="date" name="dari" defaultValue={dari} />
        </FilterField>
        <FilterField label="Sampai tanggal">
          <Input type="date" name="sampai" defaultValue={sampai} />
        </FilterField>
        <FilterField label="Kategori">
          <NativeSelect name="kategori" defaultValue={kategori ?? ""}>
            <option value="">Semua kategori</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {EXPENSE_CATEGORY_LABEL[c]}
              </option>
            ))}
          </NativeSelect>
        </FilterField>
        <FilterField label="Tampilkan">
          <NativeSelect name="terhapus" defaultValue={showDeleted ? "1" : ""}>
            <option value="">Hanya yang tercatat</option>
            <option value="1">Termasuk yang dihapus</option>
          </NativeSelect>
        </FilterField>
      </FilterBar>

      <div className="mb-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <p className="text-sm text-muted-foreground">Total pengeluaran (sesuai filter)</p>
        <p className="text-2xl font-bold text-destructive">{formatRupiah(Number(sum._sum.amount ?? 0))}</p>
      </div>

      <ResponsiveTable
        rows={expenses}
        rowKey={(e) => e.id}
        rowHref={(e) => `/pengeluaran/${e.id}`}
        empty={
          <EmptyState
            title="Belum ada pengeluaran"
            action={
              <Button asChild>
                <Link href="/pengeluaran/baru">Catat pengeluaran</Link>
              </Button>
            }
          />
        }
        columns={[
          { header: "Keterangan", cell: (e) => e.description },
          { header: "Tanggal", cell: (e) => formatDate(e.date) },
          { header: "Kategori", cell: (e) => EXPENSE_CATEGORY_LABEL[e.category] },
          {
            header: "Jumlah",
            cell: (e) => <span className={e.isDeleted ? "line-through opacity-60" : "font-semibold"}>{formatRupiah(e.amount)}</span>,
            align: "right",
          },
          { header: "Cara", cell: (e) => PAYMENT_METHOD_LABEL[e.method], hideOnMobile: true },
          {
            header: "Info",
            cell: (e) =>
              e.isDeleted ? (
                <StatusPill tone="danger">Dihapus</StatusPill>
              ) : e.attachmentPath ? (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <Paperclip className="size-4" aria-hidden /> Ada struk
                </span>
              ) : (
                "-"
              ),
          },
        ]}
      />
      <Pagination
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        basePath="/pengeluaran"
        params={{ q, dari, sampai, kategori, terhapus: showDeleted ? "1" : undefined }}
      />
    </>
  );
}
