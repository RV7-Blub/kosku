import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { pageArgs, PAGE_SIZE } from "@/lib/services/common";
import { formatDate } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { formatPhone } from "@/lib/whatsapp";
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
  TenantStatusBadge,
} from "@/components/app/ui-bits";

export const metadata: Metadata = { title: "Data Penghuni" };

export default async function TenantsPage(props: PageProps<"/penghuni">) {
  await getPageContext();
  const sp = await props.searchParams;
  const q = str(sp, "q");
  const status = oneOf(sp, "status", ["AKTIF", "KELUAR", "SEMUA"] as const) ?? "AKTIF";
  const { skip, take, page } = pageArgs(int(sp, "halaman"));
  const digits = q?.replace(/\D/g, "");

  const where = {
    ...(status !== "SEMUA" ? { status } : {}),
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" as const } },
            ...(digits && digits.length >= 3 ? [{ phone: { contains: digits.replace(/^0/, "") } }] : []),
            { room: { number: { contains: q, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };
  const [tenants, total] = await Promise.all([
    prisma.tenant.findMany({
      where,
      include: { room: { select: { number: true } }, occupancies: { orderBy: { startDate: "desc" }, take: 1, include: { room: { select: { number: true } } } } },
      orderBy: [{ status: "asc" }, { fullName: "asc" }],
      skip,
      take,
    }),
    prisma.tenant.count({ where }),
  ]);

  return (
    <>
      <PageHeader
        title="Data Penghuni"
        description={`${total} penghuni ${status === "AKTIF" ? "aktif" : status === "KELUAR" ? "yang sudah keluar" : ""}`}
        actions={
          <Button asChild size="lg">
            <Link href="/penghuni/baru">
              <UserPlus aria-hidden /> Tambah Penghuni
            </Link>
          </Button>
        }
      />
      <FilterBar resetHref="/penghuni">
        <FilterField label="Cari nama / no. HP / kamar" className="sm:flex-1">
          <Input name="q" defaultValue={q} placeholder="Contoh: Siti" />
        </FilterField>
        <FilterField label="Status">
          <NativeSelect name="status" defaultValue={status}>
            <option value="AKTIF">Penghuni aktif</option>
            <option value="KELUAR">Sudah keluar</option>
            <option value="SEMUA">Semua</option>
          </NativeSelect>
        </FilterField>
      </FilterBar>
      <ResponsiveTable
        rows={tenants}
        rowKey={(t) => t.id}
        rowHref={(t) => `/penghuni/${t.id}`}
        empty={
          <EmptyState
            title={q ? "Penghuni tidak ditemukan" : "Belum ada penghuni"}
            action={
              <Button asChild>
                <Link href="/penghuni/baru">Tambah penghuni</Link>
              </Button>
            }
          />
        }
        columns={[
          { header: "Nama", cell: (t) => t.fullName },
          { header: "Kamar", cell: (t) => (t.room ? `Kamar ${t.room.number}` : t.occupancies[0] ? `(dulu ${t.occupancies[0].room.number})` : "-") },
          { header: "No. HP", cell: (t) => formatPhone(t.phone) },
          { header: "Sewa / bulan", cell: (t) => formatRupiah(t.monthlyRent), align: "right" },
          { header: "Jatuh tempo", cell: (t) => `Tgl ${t.dueDay}`, hideOnMobile: true },
          { header: "Masuk", cell: (t) => formatDate(t.moveInDate), hideOnMobile: true },
          { header: "Status", cell: (t) => <TenantStatusBadge status={t.status} /> },
        ]}
      />
      <Pagination page={page} total={total} pageSize={PAGE_SIZE} basePath="/penghuni" params={{ q, status }} />
    </>
  );
}
