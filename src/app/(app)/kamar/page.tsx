import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { pageArgs, PAGE_SIZE } from "@/lib/services/common";
import { formatRupiah } from "@/lib/money";
import { ROOM_STATUS_LABEL } from "@/lib/labels";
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
  RoomStatusBadge,
} from "@/components/app/ui-bits";

export const metadata: Metadata = { title: "Data Kamar" };

const STATUSES = ["KOSONG", "TERISI", "PERBAIKAN", "TIDAK_TERSEDIA"] as const;

export default async function RoomsPage(props: PageProps<"/kamar">) {
  await getPageContext();
  const sp = await props.searchParams;
  const q = str(sp, "q");
  const status = oneOf(sp, "status", STATUSES);
  const { skip, take, page } = pageArgs(int(sp, "halaman"));

  const where = {
    ...(status ? { status } : {}),
    ...(q
      ? { OR: [{ number: { contains: q, mode: "insensitive" as const } }, { name: { contains: q, mode: "insensitive" as const } }] }
      : {}),
  };
  const [rooms, total] = await Promise.all([
    prisma.room.findMany({
      where,
      orderBy: { number: "asc" },
      skip,
      take,
      include: { currentTenants: { where: { status: "AKTIF" }, select: { fullName: true } } },
    }),
    prisma.room.count({ where }),
  ]);

  return (
    <>
      <PageHeader
        title="Data Kamar"
        description={`${total} kamar`}
        actions={
          <Button asChild size="lg">
            <Link href="/kamar/baru">
              <Plus aria-hidden /> Tambah Kamar
            </Link>
          </Button>
        }
      />
      <FilterBar resetHref="/kamar">
        <FilterField label="Cari nomor / nama kamar" className="sm:flex-1">
          <Input name="q" defaultValue={q} placeholder="Contoh: 101" />
        </FilterField>
        <FilterField label="Status">
          <NativeSelect name="status" defaultValue={status ?? ""}>
            <option value="">Semua status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {ROOM_STATUS_LABEL[s]}
              </option>
            ))}
          </NativeSelect>
        </FilterField>
      </FilterBar>
      <ResponsiveTable
        rows={rooms}
        rowKey={(r) => r.id}
        rowHref={(r) => `/kamar/${r.id}`}
        empty={
          <EmptyState
            title={q || status ? "Kamar tidak ditemukan" : "Belum ada kamar"}
            description={q || status ? "Coba ubah kata pencarian atau filter." : "Tambahkan kamar pertama Anda."}
            action={
              <Button asChild>
                <Link href="/kamar/baru">Tambah kamar</Link>
              </Button>
            }
          />
        }
        columns={[
          { header: "Kamar", cell: (r) => `Kamar ${r.number}` },
          { header: "Nama", cell: (r) => r.name ?? "-", hideOnMobile: true },
          { header: "Harga / bulan", cell: (r) => formatRupiah(r.monthlyRent), align: "right" },
          { header: "Status", cell: (r) => <RoomStatusBadge status={r.status} /> },
          { header: "Penghuni", cell: (r) => r.currentTenants[0]?.fullName ?? "-" },
        ]}
      />
      <Pagination page={page} total={total} pageSize={PAGE_SIZE} basePath="/kamar" params={{ q, status }} />
    </>
  );
}
