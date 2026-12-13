import type { Metadata } from "next";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { buildReport, resolveRange } from "@/lib/services/reports";
import { formatDate, formatDateTime, formatPeriod, shortPeriod } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { EXPENSE_CATEGORY_LABEL, PAYMENT_METHOD_LABEL, ROOM_STATUS_LABEL, type ExpenseCategoryValue, paymentKindLabel } from "@/lib/labels";
import { str } from "@/lib/params";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  EmptyState,
  FilterField,
  InvoiceStatusBadge,
  Money,
  NativeSelect,
  PageHeader,
  ResponsiveTable,
  RoomStatusBadge,
  Section,
  StatusPill,
  DpPill
} from "@/components/app/ui-bits";
import { IncomeExpenseChart } from "@/components/app/charts";

export const metadata: Metadata = { title: "Laporan" };

export default async function ReportsPage(props: PageProps<"/laporan">) {
  const { tz, today } = await getPageContext();
  const sp = await props.searchParams;
  const params = { rentang: str(sp, "rentang"), dari: str(sp, "dari"), sampai: str(sp, "sampai"), tahun: str(sp, "tahun") };
  const range = resolveRange(params, tz);
  const r = await buildReport(prisma, range, tz);
  const qs = new URLSearchParams(
    Object.entries({ rentang: range.preset, dari: range.from, sampai: range.to, tahun: range.from.slice(0, 4) }).filter(([, v]) => v) as [string, string][],
  ).toString();
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: 6 }, (_, i) => thisYear - i);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Laporan Keuangan"
        description={`Periode: ${range.label}`}
        actions={
          <>
            <Button asChild size="lg" variant="outline">
              <a href={`/api/laporan/pdf?${qs}`}>
                <FileDown aria-hidden /> Unduh PDF
              </a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href={`/api/laporan/excel?${qs}`}>
                <FileSpreadsheet aria-hidden /> Unduh Excel
              </a>
            </Button>
          </>
        }
      />

      <form method="get" className="no-print flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:flex-row sm:flex-wrap sm:items-end">
        <FilterField label="Rentang waktu">
          <NativeSelect name="rentang" defaultValue={range.preset}>
            <option value="hari-ini">Hari ini</option>
            <option value="bulan-ini">Bulan ini</option>
            <option value="bulan-lalu">Bulan lalu</option>
            <option value="tahun">Satu tahun</option>
            <option value="kustom">Pilih tanggal sendiri</option>
          </NativeSelect>
        </FilterField>
        <FilterField label="Tahun (untuk 'Satu tahun')">
          <NativeSelect name="tahun" defaultValue={range.preset === "tahun" ? range.from.slice(0, 4) : String(thisYear)}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </NativeSelect>
        </FilterField>
        <FilterField label="Dari tanggal (kustom)">
          <Input type="date" name="dari" defaultValue={range.preset === "kustom" ? range.from : ""} />
        </FilterField>
        <FilterField label="Sampai tanggal (kustom)">
          <Input type="date" name="sampai" defaultValue={range.preset === "kustom" ? range.to : ""} />
        </FilterField>
        <Button type="submit">Tampilkan</Button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl bg-success-soft p-5 ring-1 ring-success/20">
          <p className="text-base">Pemasukan (uang diterima)</p>
          <p className="text-2xl font-bold text-success">{formatRupiah(r.summary.income)}</p>
          {r.summary.reversals !== 0 && (
            <p className="text-sm">
              Kotor {formatRupiah(r.summary.grossReceived)}, pembatalan {formatRupiah(r.summary.reversals)}
            </p>
          )}
        </div>
        <div className="rounded-xl bg-danger-soft p-5 ring-1 ring-destructive/20">
          <p className="text-base">Pengeluaran</p>
          <p className="text-2xl font-bold text-destructive">{formatRupiah(r.summary.expenses)}</p>
        </div>
        <div className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
          <p className="text-base">Arus kas bersih</p>
          <p className={r.summary.net < 0 ? "text-2xl font-bold text-destructive" : "text-2xl font-bold"}>{formatRupiah(r.summary.net)}</p>
          <p className="text-sm text-muted-foreground">Pemasukan − pengeluaran</p>
        </div>
        <div className="rounded-xl bg-warning-soft p-5 ring-1 ring-warning/25">
          <p className="text-base">Piutang sewa (belum dibayar)</p>
          <p className="text-2xl font-bold text-warning">{formatRupiah(r.summary.outstanding)}</p>
          <p className="text-sm">{r.summary.outstandingCount} tagihan · bukan pemasukan</p>
        </div>
      </div>
      <p className="rounded-xl bg-muted p-4 text-base">
        Catatan: pemasukan hanya menghitung uang yang benar-benar diterima pada {range.label.toLowerCase()}. Total tagihan untuk
        bulan-bulan di rentang ini adalah {formatRupiah(r.summary.billedInPeriods)} ({r.summary.billedCount} tagihan) — angka ini
        bukan pemasukan.
      </p>

      {r.monthly.length > 1 && (
        <Section title="Per Bulan">
          <IncomeExpenseChart data={r.monthly.map((m) => ({ label: shortPeriod(m.period), income: m.income, expenses: m.expenses }))} />
          <div className="mt-4">
            <ResponsiveTable
              rows={r.monthly}
              rowKey={(m) => m.period}
              columns={[
                { header: "Bulan", cell: (m) => formatPeriod(m.period) },
                { header: "Pemasukan", cell: (m) => formatRupiah(m.income), align: "right" },
                { header: "Pengeluaran", cell: (m) => formatRupiah(m.expenses), align: "right" },
                { header: "Bersih", cell: (m) => <Money value={m.net} className="font-semibold" />, align: "right" },
              ]}
            />
          </div>
        </Section>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Pengeluaran per Kategori">
          {r.expensesByCategory.length === 0 ? (
            <EmptyState title="Tidak ada pengeluaran" />
          ) : (
            <ul className="flex flex-col divide-y">
              {r.expensesByCategory
                .sort((a, b) => b.amount - a.amount)
                .map((c) => (
                  <li key={c.category} className="flex justify-between py-2.5">
                    <span>{EXPENSE_CATEGORY_LABEL[c.category as ExpenseCategoryValue]}</span>
                    <span className="font-semibold">{formatRupiah(c.amount)}</span>
                  </li>
                ))}
            </ul>
          )}
        </Section>
        <Section title="Hunian Kamar (saat ini)" description={`Tingkat hunian ${r.occupancy.rate}%`}>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["TERISI", "KOSONG", "PERBAIKAN", "TIDAK_TERSEDIA"] as const).map((k) => (
              <li key={k} className="rounded-xl bg-muted p-3 text-center">
                <p className="text-2xl font-bold">{r.occupancy.counts[k]}</p>
                <p className="text-sm">{ROOM_STATUS_LABEL[k]}</p>
              </li>
            ))}
          </ul>
          <ul className="mt-4 flex flex-col divide-y">
            {r.occupancy.rooms.map((room) => (
              <li key={room.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  Kamar {room.number} {room.currentTenants[0] && <span className="text-muted-foreground">· {room.currentTenants[0].fullName}</span>}
                </span>
                <RoomStatusBadge status={room.status} />
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section title="Riwayat Pembayaran" description={`${r.payments.length} transaksi`}>
        <ResponsiveTable
          rows={r.payments}
          rowKey={(p) => p.id}
          rowHref={(p) => `/pembayaran/${p.id}`}
          empty={<EmptyState title="Tidak ada pembayaran pada periode ini" />}
          columns={[
            { header: "Tanggal", cell: (p) => formatDateTime(p.paidAt, tz) },
            { header: "Penghuni", cell: (p) => `${p.tenant.fullName} · Kmr ${p.invoice.room.number}` },
            { header: "Periode tagihan", cell: (p) => formatPeriod(p.invoice.period) },
            { header: "Cara", cell: (p) => PAYMENT_METHOD_LABEL[p.method], hideOnMobile: true },
            { header: "Jumlah", cell: (p) => <Money value={p.amount} className="font-semibold" />, align: "right" },
            {
              header: "Keterangan",
              cell: (p) =>
                p.kind === "PEMBATALAN" ? (
                  <StatusPill tone="neutral">{paymentKindLabel(p)}</StatusPill>
                ) : (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {p.receiptNumber}
                    {p.isDownPayment && <DpPill />}
                  </span>
                ),
              hideOnMobile: true,
            },
          ]}
        />
      </Section>

      <Section title="Riwayat Pengeluaran" description={`${r.expenses.length} transaksi`}>
        <ResponsiveTable
          rows={r.expenses}
          rowKey={(e) => e.id}
          rowHref={(e) => `/pengeluaran/${e.id}`}
          empty={<EmptyState title="Tidak ada pengeluaran pada periode ini" />}
          columns={[
            { header: "Tanggal", cell: (e) => formatDate(e.date) },
            { header: "Keterangan", cell: (e) => e.description },
            { header: "Kategori", cell: (e) => EXPENSE_CATEGORY_LABEL[e.category] },
            { header: "Jumlah", cell: (e) => formatRupiah(e.amount), align: "right" },
          ]}
        />
      </Section>

      <Section title="Tagihan Belum Lunas (Piutang)" description="Per hari ini, semua periode">
        <ResponsiveTable
          rows={r.outstanding}
          rowKey={(i) => i.id}
          rowHref={(i) => `/tagihan/${i.id}`}
          empty={<EmptyState title="Tidak ada piutang" description="Semua tagihan sudah lunas." />}
          columns={[
            { header: "Penghuni", cell: (i) => `${i.tenant.fullName} · Kmr ${i.room.number}` },
            { header: "Periode", cell: (i) => formatPeriod(i.period) },
            { header: "Jatuh tempo", cell: (i) => formatDate(i.dueDate) },
            { header: "Sisa", cell: (i) => formatRupiah(i.outstanding), align: "right" },
            { header: "Status", cell: (i) => <InvoiceStatusBadge status={i.displayStatus} /> },
          ]}
        />
      </Section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Penghuni Masuk" description={range.label}>
          {r.tenantsMovedIn.length === 0 ? (
            <EmptyState title="Tidak ada penghuni masuk" />
          ) : (
            <ul className="flex flex-col divide-y">
              {r.tenantsMovedIn.map((t) => (
                <li key={t.id} className="flex justify-between gap-3 py-2.5">
                  <span>
                    {t.fullName} {t.occupancies[0] && <span className="text-muted-foreground">· Kamar {t.occupancies[0].room.number}</span>}
                  </span>
                  <span>{formatDate(t.moveInDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Penghuni Keluar" description={range.label}>
          {r.tenantsMovedOut.length === 0 ? (
            <EmptyState title="Tidak ada penghuni keluar" />
          ) : (
            <ul className="flex flex-col divide-y">
              {r.tenantsMovedOut.map((t) => (
                <li key={t.id} className="flex justify-between gap-3 py-2.5">
                  <span>
                    {t.fullName} {t.occupancies[0] && <span className="text-muted-foreground">· Kamar {t.occupancies[0].room.number}</span>}
                  </span>
                  <span>{formatDate(t.moveOutDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
