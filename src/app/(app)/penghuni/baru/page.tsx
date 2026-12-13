import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { int } from "@/lib/params";
import { instantToTime } from "@/lib/dates";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/app/ui-bits";
import { TenantCreateForm } from "../tenant-form";

export const metadata: Metadata = { title: "Tambah Penghuni" };

export default async function NewTenantPage(props: PageProps<"/penghuni/baru">) {
  const { settings, today, tz } = await getPageContext();
  const sp = await props.searchParams;
  const rooms = await prisma.room.findMany({
    where: { status: "KOSONG", occupancies: { none: { endDate: null } } },
    orderBy: { number: "asc" },
    select: { id: true, number: true, name: true, monthlyRent: true },
  });
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Tambah Penghuni" description="Catat penghuni baru yang masuk ke kamar kosong." back={{ href: "/penghuni", label: "Kembali ke daftar penghuni" }} />
      <Card>
        <CardContent>
          {rooms.length === 0 ? (
            <EmptyState
              title="Tidak ada kamar kosong"
              description="Semua kamar sedang terisi atau dalam perbaikan. Tambah kamar baru atau ubah status kamar terlebih dahulu."
              action={
                <Button asChild>
                  <Link href="/kamar">Lihat data kamar</Link>
                </Button>
              }
            />
          ) : (
            <TenantCreateForm rooms={rooms} defaultRoomId={int(sp, "kamar")} defaultDueDay={settings.defaultDueDay} today={today} nowTime={instantToTime(new Date(), tz)} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
