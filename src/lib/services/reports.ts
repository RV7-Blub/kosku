import type { DbOrTx } from "../db";
import {
  addDaysISO,
  addMonths,
  dateRangeToUtc,
  formatDate,
  formatPeriod,
  isValidDateISO,
  periodEndISO,
  periodOf,
  periodStartISO,
  periodsBetween,
  toDbDate,
  todayISO,
} from "../dates";
import { displayInvoiceStatus } from "./invoices";

// ATURAN AKUNTANSI (kas):
// - Pemasukan = uang yang benar-benar diterima (transaksi Payment) dalam rentang tanggal.
//   Pembatalan (nilai negatif) mengurangi pemasukan pada tanggal pembatalannya.
// - Tagihan yang belum dibayar adalah PIUTANG, bukan pemasukan.
// - Pengeluaran = transaksi pengeluaran yang tercatat (yang dihapus tidak dihitung).
// - Arus kas bersih = pemasukan âˆ’ pengeluaran.

export type DateRange = { from: string; to: string; label: string; preset: RangePreset };
export type RangePreset = "hari-ini" | "bulan-ini" | "bulan-lalu" | "tahun" | "kustom";

export function resolveRange(
  params: { rentang?: string; dari?: string; sampai?: string; tahun?: string },
  tz: string,
): DateRange {
  const today = todayISO(tz);
  const preset = (params.rentang ?? "bulan-ini") as RangePreset;
  switch (preset) {
    case "hari-ini":
      return { from: today, to: today, label: `Hari ini (${formatDate(today)})`, preset };
    case "bulan-lalu": {
      const p = addMonths(periodOf(today), -1);
      return { from: periodStartISO(p), to: periodEndISO(p), label: formatPeriod(p), preset };
    }
    case "tahun": {
      const y = /^\d{4}$/.test(params.tahun ?? "") ? params.tahun! : today.slice(0, 4);
      return { from: `${y}-01-01`, to: `${y}-12-31`, label: `Tahun ${y}`, preset };
    }
    case "kustom": {
      let from = params.dari && isValidDateISO(params.dari) ? params.dari : periodStartISO(periodOf(today));
      let to = params.sampai && isValidDateISO(params.sampai) ? params.sampai : today;
      if (from > to) [from, to] = [to, from];
      return { from, to, label: `${formatDate(from)} â€“ ${formatDate(to)}`, preset };
    }
    default: {
      const p = periodOf(today);
      return { from: periodStartISO(p), to: periodEndISO(p), label: formatPeriod(p), preset: "bulan-ini" };
    }
  }
}

/** Total uang diterima (bersih setelah pembatalan) pada rentang tanggal. */
export async function sumIncome(db: DbOrTx, fromISO: string, toISO: string, tz: string): Promise<number> {
  const r = dateRangeToUtc(fromISO, toISO, tz);
  const agg = await db.payment.aggregate({ where: { paidAt: { gte: r.gte, lt: r.lt } }, _sum: { amount: true } });
  return Number(agg._sum.amount ?? 0);
}

/** Total pengeluaran tercatat (tidak termasuk yang dihapus) pada rentang tanggal. */
export async function sumExpenses(db: DbOrTx, fromISO: string, toISO: string): Promise<number> {
  const agg = await db.expense.aggregate({
    where: { isDeleted: false, date: { gte: toDbDate(fromISO), lte: toDbDate(toISO) } },
    _sum: { amount: true },
  });
  return Number(agg._sum.amount ?? 0);
}

export async function cashFlow(db: DbOrTx, fromISO: string, toISO: string, tz: string) {
  const [income, expenses] = await Promise.all([sumIncome(db, fromISO, toISO, tz), sumExpenses(db, fromISO, toISO)]);
  return { income, expenses, net: income - expenses };
}

/** Pemasukan & pengeluaran per bulan untuk grafik. */
export async function monthlySeries(db: DbOrTx, fromPeriod: string, toPeriod: string, tz: string) {
  const periods = periodsBetween(fromPeriod, toPeriod);
  const r = dateRangeToUtc(periodStartISO(fromPeriod), periodEndISO(toPeriod), tz);
  const inc = await db.$queryRaw<{ p: string; total: bigint }[]>`
    SELECT to_char(("paidAt" AT TIME ZONE ${tz}), 'YYYY-MM') AS p, SUM("amount")::bigint AS total
    FROM "Payment" WHERE "paidAt" >= ${r.gte} AND "paidAt" < ${r.lt}
    GROUP BY 1`;
  const exp = await db.$queryRaw<{ p: string; total: bigint }[]>`
    SELECT to_char("date", 'YYYY-MM') AS p, SUM("amount")::bigint AS total
    FROM "Expense" WHERE NOT "isDeleted"
      AND "date" >= ${toDbDate(periodStartISO(fromPeriod))}::date
      AND "date" <= ${toDbDate(periodEndISO(toPeriod))}::date
    GROUP BY 1`;
  const incMap = new Map(inc.map((x) => [x.p, Number(x.total)]));
  const expMap = new Map(exp.map((x) => [x.p, Number(x.total)]));
  return periods.map((p) => {
    const income = incMap.get(p) ?? 0;
    const expenses = expMap.get(p) ?? 0;
    return { period: p, label: formatPeriod(p), income, expenses, net: income - expenses };
  });
}

export async function roomOccupancy(db: DbOrTx) {
  const rooms = await db.room.findMany({
    orderBy: { number: "asc" },
    include: { currentTenants: { where: { status: "AKTIF" }, select: { id: true, fullName: true, phone: true } } },
  });
  const counts = { total: rooms.length, TERISI: 0, KOSONG: 0, PERBAIKAN: 0, TIDAK_TERSEDIA: 0 };
  for (const r of rooms) counts[r.status]++;
  const usable = counts.total - counts.TIDAK_TERSEDIA;
  const rate = usable > 0 ? Math.round((counts.TERISI / usable) * 100) : 0;
  return { rooms, counts, rate };
}

/** Tagihan yang masih punya sisa (piutang), diurutkan dari jatuh tempo terlama. */
export async function outstandingInvoices(db: DbOrTx, today: string, opts: { overdueOnly?: boolean; take?: number } = {}) {
  const invoices = await db.invoice.findMany({
    where: {
      status: { in: ["BELUM_DIBAYAR", "SEBAGIAN"] },
      ...(opts.overdueOnly ? { dueDate: { lt: toDbDate(today) } } : {}),
    },
    include: { tenant: { select: { id: true, fullName: true, phone: true, status: true } }, room: { select: { number: true } } },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
    take: opts.take,
  });
  return invoices.map((i) => ({
    ...i,
    outstanding: i.totalAmount - i.amountPaid,
    displayStatus: displayInvoiceStatus(i, today),
  }));
}

export async function dashboardData(db: DbOrTx, period: string, tz: string) {
  const today = todayISO(tz);
  const from = periodStartISO(period);
  const to = periodEndISO(period);
  const weekAhead = addDaysISO(today, 7);

  const [
    occupancy,
    activeTenants,
    flow,
    periodUnpaid,
    overdue,
    recentPayments,
    upcoming,
    recentExpenses,
    series,
  ] = await Promise.all([
    roomOccupancy(db),
    db.tenant.count({ where: { status: "AKTIF" } }),
    cashFlow(db, from, to, tz),
    db.invoice.aggregate({
      where: { period, status: { in: ["BELUM_DIBAYAR", "SEBAGIAN"] } },
      _count: { _all: true },
      _sum: { totalAmount: true, amountPaid: true },
    }),
    outstandingInvoices(db, today, { overdueOnly: true }),
    db.payment.findMany({
      orderBy: { paidAt: "desc" },
      take: 5,
      include: { tenant: { select: { fullName: true } }, invoice: { select: { period: true, room: { select: { number: true } } } } },
    }),
    db.invoice.findMany({
      where: {
        status: { in: ["BELUM_DIBAYAR", "SEBAGIAN"] },
        dueDate: { gte: toDbDate(today), lte: toDbDate(weekAhead) },
      },
      include: { tenant: { select: { id: true, fullName: true, phone: true } }, room: { select: { number: true } } },
      orderBy: { dueDate: "asc" },
      take: 10,
    }),
    db.expense.findMany({ where: { isDeleted: false }, orderBy: [{ date: "desc" }, { id: "desc" }], take: 5 }),
    monthlySeries(db, addMonths(period, -5), period, tz),
  ]);

  return {
    today,
    period,
    occupancy,
    activeTenants,
    flow,
    periodUnpaid: {
      count: periodUnpaid._count._all,
      amount: Number(periodUnpaid._sum.totalAmount ?? 0) - Number(periodUnpaid._sum.amountPaid ?? 0),
    },
    overdue,
    overdueAmount: overdue.reduce((s, i) => s + i.outstanding, 0),
    recentPayments,
    upcoming: upcoming.map((i) => ({ ...i, outstanding: i.totalAmount - i.amountPaid })),
    recentExpenses,
    series,
  };
}

/** Data lengkap untuk halaman laporan, PDF, dan Excel. */
export async function buildReport(db: DbOrTx, range: DateRange, tz: string) {
  const today = todayISO(tz);
  const r = dateRangeToUtc(range.from, range.to, tz);

  const [payments, expenses, outstanding, occupancy, tenantsMovedIn, tenantsMovedOut, billed] = await Promise.all([
    db.payment.findMany({
      where: { paidAt: { gte: r.gte, lt: r.lt } },
      orderBy: { paidAt: "asc" },
      include: {
        tenant: { select: { fullName: true } },
        invoice: { select: { number: true, period: true, room: { select: { number: true } } } },
      },
    }),
    db.expense.findMany({
      where: { isDeleted: false, date: { gte: toDbDate(range.from), lte: toDbDate(range.to) } },
      orderBy: [{ date: "asc" }, { id: "asc" }],
    }),
    outstandingInvoices(db, today),
    roomOccupancy(db),
    db.tenant.findMany({
      where: { moveInDate: { gte: toDbDate(range.from), lte: toDbDate(range.to) } },
      include: { occupancies: { include: { room: { select: { number: true } } }, orderBy: { startDate: "asc" }, take: 1 } },
      orderBy: { moveInDate: "asc" },
    }),
    db.tenant.findMany({
      where: { moveOutDate: { gte: toDbDate(range.from), lte: toDbDate(range.to) } },
      include: { occupancies: { include: { room: { select: { number: true } } }, orderBy: { startDate: "desc" }, take: 1 } },
      orderBy: { moveOutDate: "asc" },
    }),
    db.invoice.aggregate({
      where: {
        status: { not: "BATAL" },
        period: { gte: periodOf(range.from), lte: periodOf(range.to) },
      },
      _sum: { totalAmount: true, amountPaid: true },
      _count: { _all: true },
    }),
  ]);

  const grossReceived = payments.filter((p) => p.kind === "PEMBAYARAN").reduce((s, p) => s + p.amount, 0);
  const reversals = payments.filter((p) => p.kind === "PEMBATALAN").reduce((s, p) => s + p.amount, 0);
  const income = grossReceived + reversals;
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);

  const byCategory = new Map<string, number>();
  for (const e of expenses) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount);

  const series = monthlySeries(db, periodOf(range.from), periodOf(range.to), tz);

  return {
    range,
    generatedAt: new Date(),
    today,
    summary: {
      grossReceived,
      reversals,
      income,
      expenses: totalExpenses,
      net: income - totalExpenses,
      outstanding: outstanding.reduce((s, i) => s + i.outstanding, 0),
      outstandingCount: outstanding.length,
      billedInPeriods: Number(billed._sum.totalAmount ?? 0),
      billedCount: billed._count._all,
    },
    payments,
    expenses,
    expensesByCategory: [...byCategory.entries()].map(([category, amount]) => ({ category, amount })),
    outstanding,
    occupancy,
    tenantsMovedIn,
    tenantsMovedOut,
    monthly: await series,
  };
}
export type Report = Awaited<ReturnType<typeof buildReport>>;

