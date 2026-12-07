import "server-only";
import ExcelJS from "exceljs";
import { formatDate, formatPeriod, fromDbDate, instantToDateISO, instantToTime } from "../dates";
import { EXPENSE_CATEGORY_LABEL, INVOICE_STATUS_LABEL, PAYMENT_METHOD_LABEL, ROOM_STATUS_LABEL, type ExpenseCategoryValue } from "../labels";
import type { Report } from "../services/reports";

const RUPIAH = '"Rp"#,##0;[Red]-"Rp"#,##0';

function styleHeader(ws: ExcelJS.Worksheet) {
  const row = ws.getRow(1);
  row.font = { bold: true };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3E4E8" } };
  row.alignment = { vertical: "middle" };
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

export async function renderReportXlsx(r: Report, kosName: string, tz: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = kosName;
  wb.created = new Date();

  const sum = wb.addWorksheet("Ringkasan");
  sum.columns = [
    { header: "Keterangan", key: "k", width: 44 },
    { header: "Nilai", key: "v", width: 22 },
  ];
  styleHeader(sum);
  sum.addRows([
    { k: "Nama kos", v: kosName },
    { k: "Periode", v: `${r.range.label} (${formatDate(r.range.from)} – ${formatDate(r.range.to)})` },
    { k: "Pemasukan (uang diterima, bersih)", v: r.summary.income },
    { k: "  Pemasukan kotor", v: r.summary.grossReceived },
    { k: "  Pembatalan pembayaran", v: r.summary.reversals },
    { k: "Pengeluaran", v: r.summary.expenses },
    { k: "Arus kas bersih", v: r.summary.net },
    { k: "Piutang / tagihan belum dibayar (saat ini)", v: r.summary.outstanding },
    { k: "Total ditagihkan untuk bulan di periode ini (bukan pemasukan)", v: r.summary.billedInPeriods },
    { k: "Tingkat hunian saat ini", v: `${r.occupancy.rate}%` },
  ]);
  for (let i = 4; i <= 10; i++) sum.getCell(`B${i}`).numFmt = RUPIAH;

  const monthly = wb.addWorksheet("Per Bulan");
  monthly.columns = [
    { header: "Bulan", key: "m", width: 18 },
    { header: "Pemasukan", key: "i", width: 18, style: { numFmt: RUPIAH } },
    { header: "Pengeluaran", key: "e", width: 18, style: { numFmt: RUPIAH } },
    { header: "Bersih", key: "n", width: 18, style: { numFmt: RUPIAH } },
  ];
  styleHeader(monthly);
  monthly.addRows(r.monthly.map((m) => ({ m: formatPeriod(m.period), i: m.income, e: m.expenses, n: m.net })));

  const pay = wb.addWorksheet("Pembayaran");
  pay.columns = [
    { header: "Tanggal", key: "d", width: 14 },
    { header: "Jam", key: "t", width: 8 },
    { header: "No. Transaksi", key: "trx", width: 20 },
    { header: "No. Kwitansi", key: "kw", width: 18 },
    { header: "Jenis", key: "kind", width: 12 },
    { header: "Penghuni", key: "name", width: 26 },
    { header: "Kamar", key: "room", width: 8 },
    { header: "Periode Tagihan", key: "p", width: 16 },
    { header: "Cara", key: "m", width: 14 },
    { header: "Jumlah", key: "a", width: 16, style: { numFmt: RUPIAH } },
    { header: "Catatan", key: "n", width: 30 },
  ];
  styleHeader(pay);
  pay.addRows(
    r.payments.map((p) => ({
      d: instantToDateISO(p.paidAt, tz),
      t: instantToTime(p.paidAt, tz),
      trx: p.transactionNumber,
      kw: p.receiptNumber ?? "",
      kind: p.kind === "PEMBATALAN" ? "Pembatalan" : "Pembayaran",
      name: p.tenant.fullName,
      room: p.invoice.room.number,
      p: formatPeriod(p.invoice.period),
      m: PAYMENT_METHOD_LABEL[p.method],
      a: p.amount,
      n: p.notes ?? "",
    })),
  );

  const exp = wb.addWorksheet("Pengeluaran");
  exp.columns = [
    { header: "Tanggal", key: "d", width: 14 },
    { header: "No.", key: "no", width: 18 },
    { header: "Kategori", key: "c", width: 16 },
    { header: "Keterangan", key: "desc", width: 36 },
    { header: "Cara", key: "m", width: 14 },
    { header: "Jumlah", key: "a", width: 16, style: { numFmt: RUPIAH } },
    { header: "Catatan", key: "n", width: 30 },
  ];
  styleHeader(exp);
  exp.addRows(
    r.expenses.map((e) => ({
      d: fromDbDate(e.date),
      no: e.number,
      c: EXPENSE_CATEGORY_LABEL[e.category as ExpenseCategoryValue],
      desc: e.description,
      m: PAYMENT_METHOD_LABEL[e.method],
      a: e.amount,
      n: e.notes ?? "",
    })),
  );

  const out = wb.addWorksheet("Piutang");
  out.columns = [
    { header: "No. Tagihan", key: "no", width: 20 },
    { header: "Penghuni", key: "name", width: 26 },
    { header: "Kamar", key: "room", width: 8 },
    { header: "Periode", key: "p", width: 16 },
    { header: "Jatuh Tempo", key: "due", width: 14 },
    { header: "Total", key: "t", width: 16, style: { numFmt: RUPIAH } },
    { header: "Dibayar", key: "paid", width: 16, style: { numFmt: RUPIAH } },
    { header: "Sisa", key: "s", width: 16, style: { numFmt: RUPIAH } },
    { header: "Status", key: "st", width: 18 },
  ];
  styleHeader(out);
  out.addRows(
    r.outstanding.map((i) => ({
      no: i.number,
      name: i.tenant.fullName,
      room: i.room.number,
      p: formatPeriod(i.period),
      due: fromDbDate(i.dueDate),
      t: i.totalAmount,
      paid: i.amountPaid,
      s: i.outstanding,
      st: INVOICE_STATUS_LABEL[i.displayStatus],
    })),
  );

  const rooms = wb.addWorksheet("Hunian Kamar");
  rooms.columns = [
    { header: "Kamar", key: "n", width: 10 },
    { header: "Nama", key: "name", width: 22 },
    { header: "Status", key: "s", width: 18 },
    { header: "Penghuni", key: "t", width: 26 },
    { header: "Harga / bulan", key: "r", width: 16, style: { numFmt: RUPIAH } },
  ];
  styleHeader(rooms);
  rooms.addRows(
    r.occupancy.rooms.map((room) => ({
      n: room.number,
      name: room.name ?? "",
      s: ROOM_STATUS_LABEL[room.status],
      t: room.currentTenants[0]?.fullName ?? "",
      r: room.monthlyRent,
    })),
  );

  const hist = wb.addWorksheet("Riwayat Penghuni");
  hist.columns = [
    { header: "Penghuni", key: "n", width: 26 },
    { header: "Kamar", key: "r", width: 10 },
    { header: "Kejadian", key: "w", width: 12 },
    { header: "Tanggal", key: "d", width: 14 },
  ];
  styleHeader(hist);
  hist.addRows([
    ...r.tenantsMovedIn.map((t) => ({ n: t.fullName, r: t.occupancies[0]?.room.number ?? "", w: "Masuk", d: fromDbDate(t.moveInDate) })),
    ...r.tenantsMovedOut.map((t) => ({ n: t.fullName, r: t.occupancies[0]?.room.number ?? "", w: "Keluar", d: t.moveOutDate ? fromDbDate(t.moveOutDate) : "" })),
  ]);

  return Buffer.from(await wb.xlsx.writeBuffer());
}
