import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  BedDouble,
  CalendarClock,
  DoorOpen,
  FilePlus2,
  FileWarning,
  HandCoins,
  Plus,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { dashboardData } from "@/lib/services/reports";
import { formatDate, formatDateTime, formatPeriod, isValidPeriod, monthName, periodOf, shortPeriod } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { ROOM_STATUS_LABEL } from "@/lib/labels";
import { str } from "@/lib/params";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  InvoiceStatusBadge,
  Money,
  NativeSelect,
  PageHeader,
  Section,
  StatCard,
  StatusPill,
  DpPill
} from "@/components/app/ui-bits";
import { IncomeExpenseChart, OccupancyChart } from "@/components/app/charts";
import { WhatsAppButton } from "@/components/app/whatsapp-button";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage(props: PageProps<"/dashboard">) {
  const sp = await props.searchParams;
  const { settings, tz, today } = await getPageContext();

  const bulan = str(sp, "bulan");
  const tahun = str(sp, "tahun");
  const candidate = bulan && tahun ? `${tahun}-${bulan.padStart(2, "0")}` : undefined;
  const period = candidate && isValidPeriod(candidate) ? candidate : periodOf(today);
  const d = await dashboardData(prisma, period, tz);
  const [year, month] = period.split("-").map(Number);
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: 6 }, (_, i) => thisYear - 4 + i);
  const c = d.occupancy.counts;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description={`Ringkasan ${formatPeriod(period)} · Hari ini ${formatDate(today)}`}
        actions={
          <>
            <Button asChild size="lg">
              <Link href="/tagihan?status=belum-lunas">
                <HandCoins aria-hidden /> Catat Pembayaran
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/tagihan/buat-bulanan">
                <FilePlus2 aria-hidden /> Buat Tagihan Bulanan
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/pengeluaran/baru">
                <Plus aria-hidden /> Catat Pengeluaran
              </Link>
            </Button>
          </>
        }
      />

      <form method="get" className="no-print flex flex-wrap items-end gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <label className="flex flex-col gap-1.5">
          <span className="text-base font-medium">Bulan</span>
          <NativeSelect name="bulan" defaultValue={String(month).padStart(2, "0")} className="w-44">
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={String(i + 1).padStart(2, "0")}>
                {monthName(i + 1)}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-base font-medium">Tahun</span>
          <NativeSelect name="tahun" defaultValue={String(year)} className="w-32">
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </NativeSelect>
        </label>
        <Button type="submit">Tampilkan</Button>
        {period !== periodOf(today) && (
          <Button asChild variant="outline">
            <Link href="/dashboard">Bulan ini</Link>
          </Button>
        )}
      </form>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total kamar" value={c.total} icon={BedDouble} tone="neutral" href="/kamar" hint={`${c.PERBAIKAN} dalam perbaikan`} />
        <StatCard label="Kamar terisi" value={c.TERISI} icon={Users} tone="rose" href="/kamar?status=TERISI" hint={`Tingkat hunian ${d.occupancy.rate}%`} />
        <StatCard label="Kamar kosong" value={c.KOSONG} icon={DoorOpen} tone="success" href="/kamar?status=KOSONG" hint="Siap ditempati" />
        <StatCard label="Penghuni aktif" value={d.activeTenants} icon={Users} tone="rose" href="/penghuni" />
        <StatCard
          label={`Pemasukan ${formatPeriod(period)}`}
          value={formatRupiah(d.flow.income)}
          icon={TrendingUp}
          tone="success"
          hint="Uang yang benar-benar diterima"
          href="/laporan"
        />
        <StatCard
          label={`Pengeluaran ${formatPeriod(period)}`}
          value={formatRupiah(d.flow.expenses)}
          icon={TrendingDown}
          tone="danger"
          hint={`Arus kas bersih ${formatRupiah(d.flow.net)}`}
          href="/pengeluaran"
        />
        <StatCard
          label={`Tagihan belum lunas (${formatPeriod(period)})`}
          value={d.periodUnpaid.count}
          icon={FileWarning}
          tone="warning"
          hint={`Sisa ${formatRupiah(d.periodUnpaid.amount)}`}
          href={`/tagihan?periode=${period}&status=belum-lunas`}
        />
        <StatCard
          label="Tagihan terlambat"
          value={d.overdue.length}
          icon={AlertTriangle}
          tone="danger"
          hint={`Total ${formatRupiah(d.overdueAmount)}`}
          href="/tagihan?status=terlambat"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Section title="Pemasukan & Pengeluaran" description="6 bulan terakhir (pemasukan = uang diterima)" className="xl:col-span-2">
          <IncomeExpenseChart data={d.series.map((s) => ({ label: shortPeriod(s.period), income: s.income, expenses: s.expenses }))} />
        </Section>
        <Section title="Status Kamar" description={`Tingkat hunian ${d.occupancy.rate}%`}>
          <OccupancyChart
            data={(["TERISI", "KOSONG", "PERBAIKAN", "TIDAK_TERSEDIA"] as const).map((k) => ({ name: ROOM_STATUS_LABEL[k], value: c[k] }))}
          />
        </Section>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section
          title="Tagihan Terlambat"
          description="Sudah lewat jatuh tempo dan belum lunas"
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/tagihan?status=terlambat">Lihat semua</Link>
            </Button>
          }
        >
          {d.overdue.length === 0 ? (
            <EmptyState title="Tidak ada tagihan terlambat" description="Semua penghuni membayar tepat waktu. 🎉" />
          ) : (
            <ul className="flex flex-col divide-y">
              {d.overdue.slice(0, 6).map((inv) => (
                <li key={inv.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <Link href={`/tagihan/${inv.id}`} className="min-w-0 hover:underline">
                    <p className="font-semibold">
                      {inv.tenant.fullName} · Kamar {inv.room.number}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatPeriod(inv.period)} · jatuh tempo {formatDate(inv.dueDate)}
                    </p>
                    <p className="font-semibold text-destructive">Sisa {formatRupiah(inv.outstanding)}</p>
                  </Link>
                  <WhatsAppButton
                    size="sm"
                    phone={inv.tenant.phone}
                    reminder={{
                      tenantName: inv.tenant.fullName,
                      roomNumber: inv.room.number,
                      period: inv.period,
                      amount: inv.outstanding,
                      dueDate: inv.dueDate.toISOString().slice(0, 10),
                      kosName: settings.kosName,
                      overdue: true,
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Jatuh Tempo 7 Hari ke Depan" description="Tagihan yang akan segera jatuh tempo">
          {d.upcoming.length === 0 ? (
            <EmptyState title="Tidak ada tagihan yang segera jatuh tempo" />
          ) : (
            <ul className="flex flex-col divide-y">
              {d.upcoming.map((inv) => (
                <li key={inv.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <Link href={`/tagihan/${inv.id}`} className="min-w-0 hover:underline">
                    <p className="font-semibold">
                      {inv.tenant.fullName} · Kamar {inv.room.number}
                    </p>
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <CalendarClock className="size-4" aria-hidden /> {formatDate(inv.dueDate)} · Sisa{" "}
                      {formatRupiah(inv.outstanding)}
                    </p>
                  </Link>
                  <WhatsAppButton
                    size="sm"
                    phone={inv.tenant.phone}
                    reminder={{
                      tenantName: inv.tenant.fullName,
                      roomNumber: inv.room.number,
                      period: inv.period,
                      amount: inv.outstanding,
                      dueDate: inv.dueDate.toISOString().slice(0, 10),
                      kosName: settings.kosName,
                      overdue: false,
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Pembayaran Terbaru"
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/pembayaran">Lihat semua</Link>
            </Button>
          }
        >
          {d.recentPayments.length === 0 ? (
            <EmptyState title="Belum ada pembayaran" />
          ) : (
            <ul className="flex flex-col divide-y">
              {d.recentPayments.map((p) => (
                <li key={p.id}>
                  <Link href={`/pembayaran/${p.id}`} className="flex items-center justify-between gap-3 py-3 hover:underline">
                    <span className="min-w-0">
                      <span className="block font-semibold">
                        {p.tenant.fullName} · Kamar {p.invoice.room.number}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {formatDateTime(p.paidAt, tz)} · {formatPeriod(p.invoice.period)}
                      </span>
                    </span>
                    <span className="text-right">
                      <Money value={p.amount} className="block font-semibold" />
                      {p.kind === "PEMBATALAN" ? (
                        <StatusPill tone="neutral">Pembatalan</StatusPill>
                      ) : p.isDownPayment ? (
                        <DpPill />
                      ) : (
                        <InvoiceStatusBadge status={p.statusAfter} />
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Pengeluaran Terbaru"
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/pengeluaran">Lihat semua</Link>
            </Button>
          }
        >
          {d.recentExpenses.length === 0 ? (
            <EmptyState title="Belum ada pengeluaran" />
          ) : (
            <ul className="flex flex-col divide-y">
              {d.recentExpenses.map((e) => (
                <li key={e.id}>
                  <Link href={`/pengeluaran/${e.id}`} className="flex items-center justify-between gap-3 py-3 hover:underline">
                    <span className="min-w-0">
                      <span className="block font-semibold">{e.description}</span>
                      <span className="block text-sm text-muted-foreground">{formatDate(e.date)}</span>
                    </span>
                    <Money value={e.amount} className="font-semibold" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Section title="Ringkasan Kamar" description="Ketuk kamar untuk melihat detailnya">
        {d.occupancy.rooms.length === 0 ? (
          <EmptyState
            title="Belum ada kamar"
            action={
              <Button asChild>
                <Link href="/kamar/baru">Tambah kamar</Link>
              </Button>
            }
          />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {d.occupancy.rooms.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/kamar/${r.id}`}
                  className={cn(
                    "flex h-full flex-col gap-1 rounded-xl p-3 ring-1 transition-shadow hover:shadow-md",
                    r.status === "TERISI" && "bg-secondary ring-primary/20",
                    r.status === "KOSONG" && "bg-success-soft ring-success/20",
                    r.status === "PERBAIKAN" && "bg-warning-soft ring-warning/25",
                    r.status === "TIDAK_TERSEDIA" && "bg-muted ring-foreground/10",
                  )}
                >
                  <span className="text-lg font-bold">Kamar {r.number}</span>
                  <span className="text-sm font-medium">{ROOM_STATUS_LABEL[r.status]}</span>
                  <span className="truncate text-sm text-muted-foreground">
                    {r.currentTenants[0]?.fullName ?? formatRupiah(r.monthlyRent) + "/bln"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
