import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FilePlus2, Pencil, Trash2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { parseId } from "@/lib/params";
import { addMonths, formatDate, formatDateTime, formatPeriod, fromDbDate, periodOf } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { formatPhone } from "@/lib/whatsapp";
import { displayInvoiceStatus } from "@/lib/services/invoices";
import { PAYMENT_METHOD_LABEL } from "@/lib/labels";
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
  TenantStatusBadge,
  DpPill
} from "@/components/app/ui-bits";
import { ConfirmAction } from "@/components/app/confirm-action";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { deleteTenantAction } from "@/app/actions/tenants";
import { MoveOutDialog, RentChangeDialog, TransferDialog } from "./tenant-dialogs";

export const metadata: Metadata = { title: "Detail Penghuni" };

export default async function TenantDetailPage(props: PageProps<"/penghuni/[id]">) {
  const { settings, today, tz } = await getPageContext();
  const id = parseId((await props.params).id);
  const t = id
    ? await prisma.tenant.findUnique({
        where: { id },
        include: {
          room: true,
          occupancies: { include: { room: { select: { number: true } } }, orderBy: { startDate: "desc" } },
          rentRates: { orderBy: { effectivePeriod: "desc" } },
          invoices: { include: { room: { select: { number: true } } }, orderBy: [{ period: "desc" }, { id: "desc" }] },
          payments: {
            include: { invoice: { select: { number: true, period: true } } },
            orderBy: { paidAt: "desc" },
            take: 30,
          },
        },
      })
    : null;
  if (!t) notFound();

  const active = t.status === "AKTIF";
  const unpaid = t.invoices
    .filter((i) => i.status === "BELUM_DIBAYAR" || i.status === "SEBAGIAN")
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  const outstanding = unpaid.reduce((s, i) => s + i.totalAmount - i.amountPaid, 0);
  const oldestUnpaid = unpaid[0];
  const nowPeriod = periodOf(today);
  const minPeriod = periodOf(fromDbDate(t.moveInDate));
  const rentPeriods = Array.from({ length: 13 }, (_, i) => addMonths(nowPeriod, i)).filter((p) => p >= minPeriod);
  const availableRooms = active
    ? await prisma.room.findMany({
        where: { status: "KOSONG", occupancies: { none: { endDate: null } } },
        orderBy: { number: "asc" },
        select: { id: true, number: true, monthlyRent: true },
      })
    : [];
  const canDelete = t.invoices.length === 0 && t.payments.length === 0;
  const deleteAction = deleteTenantAction.bind(null, t.id);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t.fullName}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <TenantStatusBadge status={t.status} />
            {t.room ? `Kamar ${t.room.number}` : t.moveOutDate ? `Keluar ${formatDate(t.moveOutDate)}` : ""}
          </span>
        }
        back={{ href: "/penghuni", label: "Kembali ke daftar penghuni" }}
        actions={
          <>
            <Button asChild size="lg" variant="outline">
              <Link href={`/penghuni/${t.id}/ubah`}>
                <Pencil aria-hidden /> Ubah data
              </Link>
            </Button>
            {active && <RentChangeDialog tenantId={t.id} currentRent={t.monthlyRent} periods={rentPeriods} />}
            {active && <TransferDialog tenantId={t.id} rooms={availableRooms} today={today} />}
            {active && <MoveOutDialog tenantId={t.id} tenantName={t.fullName} today={today} />}
            {canDelete && (
              <ConfirmAction
                trigger={
                  <>
                    <Trash2 aria-hidden /> Hapus
                  </>
                }
                title={`Hapus data ${t.fullName}?`}
                description="Gunakan hanya bila data ini salah input. Penghuni belum punya tagihan/pembayaran sehingga aman dihapus. Bila penghuni pindah, gunakan tombol Catat keluar."
                confirmLabel="Ya, hapus data"
                danger
                action={deleteAction}
                successMessage="Data penghuni dihapus."
                redirectTo="/penghuni"
              />
            )}
          </>
        }
      />

      {outstanding > 0 && (
        <div className="flex flex-col gap-3 rounded-xl bg-warning-soft p-4 ring-1 ring-warning/25 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-lg font-semibold text-warning">Sisa tagihan: {formatRupiah(outstanding)}</p>
            <p className="text-base">{unpaid.length} tagihan belum lunas.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {oldestUnpaid && (
              <Button asChild size="lg">
                <Link href={`/pembayaran/baru?tagihan=${oldestUnpaid.id}`}>Catat pembayaran</Link>
              </Button>
            )}
            {oldestUnpaid && (
              <WhatsAppButton
                phone={t.phone}
                reminder={{
                  tenantName: t.fullName,
                  roomNumber: oldestUnpaid.room.number,
                  period: oldestUnpaid.period,
                  amount: oldestUnpaid.totalAmount - oldestUnpaid.amountPaid,
                  dueDate: fromDbDate(oldestUnpaid.dueDate),
                  kosName: settings.kosName,
                  overdue: fromDbDate(oldestUnpaid.dueDate) < today,
                }}
              />
            )}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Data Penghuni">
          <InfoList
            items={[
              { label: "Nomor HP / WA", value: formatPhone(t.phone) },
              { label: "Kamar sekarang", value: t.room ? `Kamar ${t.room.number}` : "-" },
              { label: "Tanggal masuk", value: formatDate(t.moveInDate) },
              { label: "Tanggal keluar", value: t.moveOutDate ? formatDate(t.moveOutDate) : "-" },
              { label: "Sewa per bulan (saat ini)", value: formatRupiah(t.monthlyRent) },
              { label: "Jatuh tempo", value: `Setiap tanggal ${t.dueDay}` },
              { label: "Deposit", value: t.deposit != null ? formatRupiah(t.deposit) : "-" },
              {
                label: "Kontak darurat",
                value: t.emergencyContactName || t.emergencyContactPhone
                  ? `${t.emergencyContactName ?? ""} ${t.emergencyContactPhone ? `(${formatPhone(t.emergencyContactPhone)})` : ""}`
                  : "-",
              },
              { label: "Catatan", value: t.notes ?? "-" },
              ...(t.moveOutNote ? [{ label: "Keterangan keluar", value: t.moveOutNote }] : []),
            ]}
          />
        </Section>
        <div className="flex flex-col gap-6">
          <Section title="Riwayat Kamar">
            <ul className="flex flex-col divide-y">
              {t.occupancies.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link href={`/kamar/${o.roomId}`} className="font-semibold text-primary hover:underline">
                    Kamar {o.room.number}
                  </Link>
                  <span className="text-right text-base">
                    {formatDate(o.startDate)} – {o.endDate ? formatDate(o.endDate) : "sekarang"}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
          <Section title="Riwayat Harga Sewa" description="Tagihan lama tidak berubah saat harga diubah.">
            <ul className="flex flex-col divide-y">
              {t.rentRates.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span>
                    Mulai {formatPeriod(r.effectivePeriod)}
                    {r.effectivePeriod > nowPeriod && (
                      <StatusPill tone="warning" className="ml-2">
                        Akan datang
                      </StatusPill>
                    )}
                    {r.note && <span className="block text-sm text-muted-foreground">{r.note}</span>}
                  </span>
                  <span className="font-semibold">{formatRupiah(r.amount)}</span>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>

      <Section
        title="Tagihan"
        action={
          <Button asChild variant="outline" size="sm">
            <Link href={`/tagihan/buat?penghuni=${t.id}`}>
              <FilePlus2 aria-hidden /> Buat tagihan manual
            </Link>
          </Button>
        }
      >
        <ResponsiveTable
          rows={t.invoices}
          rowKey={(i) => i.id}
          rowHref={(i) => `/tagihan/${i.id}`}
          empty={<EmptyState title="Belum ada tagihan" />}
          columns={[
            { header: "Periode", cell: (i) => formatPeriod(i.period) },
            { header: "Kamar", cell: (i) => i.room.number, hideOnMobile: true },
            { header: "Jatuh tempo", cell: (i) => formatDate(i.dueDate) },
            { header: "Total", cell: (i) => formatRupiah(i.totalAmount), align: "right" },
            { header: "Sisa", cell: (i) => formatRupiah(i.status === "BATAL" ? 0 : i.totalAmount - i.amountPaid), align: "right" },
            { header: "Status", cell: (i) => <InvoiceStatusBadge status={displayInvoiceStatus(i, today)} /> },
          ]}
        />
      </Section>

      <Section title="Riwayat Pembayaran">
        <ResponsiveTable
          rows={t.payments}
          rowKey={(p) => p.id}
          rowHref={(p) => `/pembayaran/${p.id}`}
          empty={<EmptyState title="Belum ada pembayaran" />}
          columns={[
            { header: "Tanggal", cell: (p) => formatDateTime(p.paidAt, tz) },
            { header: "Periode", cell: (p) => formatPeriod(p.invoice.period) },
            { header: "Jumlah", cell: (p) => <Money value={p.amount} />, align: "right" },
            { header: "Cara", cell: (p) => PAYMENT_METHOD_LABEL[p.method], hideOnMobile: true },
            {
              header: "Keterangan",
              cell: (p) =>
                p.kind === "PEMBATALAN" ? (
                  <StatusPill tone="neutral">Pembatalan</StatusPill>
                ) : (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {p.receiptNumber}
                    {p.isDownPayment && <DpPill />}
                  </span>
                ),
            },
          ]}
        />
      </Section>
    </div>
  );
}
