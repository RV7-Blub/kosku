import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2, UserPlus } from "lucide-react";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { parseId } from "@/lib/params";
import { formatDate, formatPeriod } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { formatPhone } from "@/lib/whatsapp";
import { displayInvoiceStatus } from "@/lib/services/invoices";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  InfoList,
  InvoiceStatusBadge,
  PageHeader,
  ResponsiveTable,
  RoomStatusBadge,
  Section,
} from "@/components/app/ui-bits";
import { ConfirmAction } from "@/components/app/confirm-action";
import { deleteRoomAction } from "@/app/actions/rooms";

export const metadata: Metadata = { title: "Detail Kamar" };

export default async function RoomDetailPage(props: PageProps<"/kamar/[id]">) {
  const { today } = await getPageContext();
  const id = parseId((await props.params).id);
  const room = id
    ? await prisma.room.findUnique({
        where: { id },
        include: {
          occupancies: { include: { tenant: true }, orderBy: { startDate: "desc" } },
          invoices: { include: { tenant: { select: { fullName: true } } }, orderBy: [{ period: "desc" }, { id: "desc" }], take: 12 },
        },
      })
    : null;
  if (!room) notFound();
  const current = room.occupancies.find((o) => o.endDate === null);
  const canDelete = room.occupancies.length === 0 && room.invoices.length === 0;
  const deleteAction = deleteRoomAction.bind(null, room.id);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Kamar ${room.number}`}
        description={room.name ?? undefined}
        back={{ href: "/kamar", label: "Kembali ke daftar kamar" }}
        actions={
          <>
            <Button asChild size="lg" variant="outline">
              <Link href={`/kamar/${room.id}/ubah`}>
                <Pencil aria-hidden /> Ubah
              </Link>
            </Button>
            {!current && room.status === "KOSONG" && (
              <Button asChild size="lg">
                <Link href={`/penghuni/baru?kamar=${room.id}`}>
                  <UserPlus aria-hidden /> Tambah penghuni
                </Link>
              </Button>
            )}
            {canDelete && (
              <ConfirmAction
                trigger={
                  <>
                    <Trash2 aria-hidden /> Hapus
                  </>
                }
                title={`Hapus kamar ${room.number}?`}
                description="Kamar ini belum pernah dipakai, jadi aman dihapus. Tindakan ini tidak bisa dibatalkan."
                confirmLabel="Ya, hapus kamar"
                danger
                action={deleteAction}
                successMessage="Kamar berhasil dihapus."
                redirectTo="/kamar"
              />
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Informasi Kamar">
          <InfoList
            items={[
              { label: "Status", value: <RoomStatusBadge status={room.status} /> },
              { label: "Harga sewa standar", value: `${formatRupiah(room.monthlyRent)} / bulan` },
              { label: "Deskripsi / fasilitas", value: room.description ?? "-" },
              { label: "Catatan", value: room.notes ?? "-" },
            ]}
          />
          {!canDelete && (
            <p className="mt-5 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
              Kamar ini punya riwayat penghuni/tagihan sehingga tidak bisa dihapus. Bila tidak dipakai lagi, ubah statusnya
              menjadi &quot;Tidak tersedia&quot;.
            </p>
          )}
        </Section>
        <Section title="Penghuni Sekarang">
          {current ? (
            <InfoList
              items={[
                {
                  label: "Nama",
                  value: (
                    <Link href={`/penghuni/${current.tenant.id}`} className="text-primary hover:underline">
                      {current.tenant.fullName}
                    </Link>
                  ),
                },
                { label: "Nomor HP", value: formatPhone(current.tenant.phone) },
                { label: "Menempati sejak", value: formatDate(current.startDate) },
                { label: "Sewa saat ini", value: formatRupiah(current.tenant.monthlyRent) },
              ]}
            />
          ) : (
            <EmptyState title="Kamar sedang tidak ditempati" />
          )}
        </Section>
      </div>

      <Section title="Riwayat Penghuni">
        <ResponsiveTable
          rows={room.occupancies}
          rowKey={(o) => o.id}
          rowHref={(o) => `/penghuni/${o.tenantId}`}
          empty={<EmptyState title="Belum ada riwayat penghuni" />}
          columns={[
            { header: "Penghuni", cell: (o) => o.tenant.fullName },
            { header: "Mulai", cell: (o) => formatDate(o.startDate) },
            { header: "Selesai", cell: (o) => (o.endDate ? formatDate(o.endDate) : "Masih menempati") },
            { header: "Keterangan", cell: (o) => o.note ?? "-", hideOnMobile: true },
          ]}
        />
      </Section>

      <Section title="Tagihan Terakhir">
        <ResponsiveTable
          rows={room.invoices}
          rowKey={(i) => i.id}
          rowHref={(i) => `/tagihan/${i.id}`}
          empty={<EmptyState title="Belum ada tagihan untuk kamar ini" />}
          columns={[
            { header: "Periode", cell: (i) => formatPeriod(i.period) },
            { header: "Penghuni", cell: (i) => i.tenant.fullName },
            { header: "Total", cell: (i) => formatRupiah(i.totalAmount), align: "right" },
            { header: "Status", cell: (i) => <InvoiceStatusBadge status={displayInvoiceStatus(i, today)} /> },
          ]}
        />
      </Section>
    </div>
  );
}
