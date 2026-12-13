import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import type { Actor } from "@/lib/services/common";
import { createRoom, deleteRoom } from "@/lib/services/rooms";
import { changeRent, createTenant, moveOutTenant } from "@/lib/services/tenants";
import {
  adjustInvoice,
  cancelInvoice,
  createManualInvoice,
  displayInvoiceStatus,
  generateMonthlyInvoices,
} from "@/lib/services/invoices";
import { getReceipt, recordPayment, reversePayment } from "@/lib/services/payments";
import { createExpense, deleteExpense, updateExpense } from "@/lib/services/expenses";
import { buildReport, cashFlow, resolveRange, sumExpenses, sumIncome } from "@/lib/services/reports";
import { AppError } from "@/lib/errors";
import { fromDbDate } from "@/lib/dates";
import { createActor, key, resetDb, testDb, TZ } from "./helpers";

const TODAY = "2026-12-07";
let db: Db;
let actor: Actor;

const roomInput = (number: string, rent = 1_500_000) => ({
  number,
  name: "",
  monthlyRent: rent,
  status: "KOSONG" as const,
  description: "",
  notes: "",
});

const tenantInput = (roomId: number, over: Partial<Parameters<typeof createTenant>[1]> = {}) => ({
  fullName: "Siti Aminah",
  phone: "0812 3456 7890",
  roomId,
  moveInDate: "2026-11-01",
  monthlyRent: 1_500_000,
  dueDay: 10,
  deposit: 500_000,
  emergencyContactName: "",
  emergencyContactPhone: "",
  notes: "",
  ...over,
});

const pay = (invoiceId: number, amount: number, over: Record<string, unknown> = {}) => ({
  invoiceId,
  amount,
  method: "TUNAI" as const,
  paidDate: "2026-12-05",
  paidTime: "10:00",
  notes: "",
  idempotencyKey: key("pay"),
  ...over,
});

async function setupTenantWithInvoice() {
  const room = await createRoom(db, roomInput("101"), actor);
  const tenant = await createTenant(db, tenantInput(room.id), actor);
  const gen = await generateMonthlyInvoices(db, "2026-12", actor, TODAY);
  const invoice = await db.invoice.findUniqueOrThrow({ where: { id: gen.created[0].id } });
  return { room, tenant, invoice };
}

beforeEach(async () => {
  db ??= testDb();
  await resetDb(db);
  actor = await createActor(db);
});

afterAll(async () => {
  await db?.$disconnect();
});

describe("Penghuni & kamar", () => {
  it("1. membuat penghuni baru (riwayat hunian & harga awal tercatat)", async () => {
    const room = await createRoom(db, roomInput("101"), actor);
    const tenant = await createTenant(db, tenantInput(room.id), actor);
    expect(tenant.status).toBe("AKTIF");
    expect(tenant.phone).toBe("6281234567890");
    const occ = await db.occupancy.findMany({ where: { tenantId: tenant.id } });
    expect(occ).toHaveLength(1);
    expect(occ[0].endDate).toBeNull();
    const rates = await db.tenantRentRate.findMany({ where: { tenantId: tenant.id } });
    expect(rates.map((r) => [r.effectivePeriod, r.amount])).toEqual([["2026-11", 1_500_000]]);
    expect(await db.activityLog.count({ where: { action: "TENANT_CREATE" } })).toBe(1);
  });

  it("2. menempatkan penghuni ke kamar: status kamar jadi Terisi & kamar tidak bisa dipakai dua penghuni", async () => {
    const room = await createRoom(db, roomInput("101"), actor);
    await createTenant(db, tenantInput(room.id), actor);
    expect((await db.room.findUniqueOrThrow({ where: { id: room.id } })).status).toBe("TERISI");
    await expect(createTenant(db, tenantInput(room.id, { fullName: "Dewi" }), actor)).rejects.toThrow(/masih ditempati/);
    // Pengaman database: unique index parsial menolak dua hunian aktif di satu kamar.
    const other = await db.tenant.create({
      data: { fullName: "X", phone: "6281111111111", moveInDate: new Date("2026-11-01"), monthlyRent: 1, dueDay: 1 },
    });
    await expect(
      db.occupancy.create({ data: { tenantId: other.id, roomId: room.id, startDate: new Date("2026-11-01") } }),
    ).rejects.toThrow();
  });

  it("kamar dengan riwayat tidak bisa dihapus", async () => {
    const { room } = await setupTenantWithInvoice();
    await expect(deleteRoom(db, room.id, actor)).rejects.toBeInstanceOf(AppError);
    const empty = await createRoom(db, roomInput("102"), actor);
    await deleteRoom(db, empty.id, actor);
    expect(await db.room.count()).toBe(1);
  });
});

describe("Tagihan", () => {
  it("3. membuat tagihan bulanan untuk penghuni aktif", async () => {
    const { invoice } = await setupTenantWithInvoice();
    expect(invoice.period).toBe("2026-12");
    expect(invoice.totalAmount).toBe(1_500_000);
    expect(invoice.amountPaid).toBe(0);
    expect(invoice.status).toBe("BELUM_DIBAYAR");
    expect(fromDbDate(invoice.dueDate)).toBe("2026-12-10");
    expect(invoice.number).toBe("INV/202612/0001");
  });

  it("4. tidak membuat tagihan ganda (diulang & bersamaan)", async () => {
    await setupTenantWithInvoice();
    const again = await generateMonthlyInvoices(db, "2026-12", actor, TODAY);
    expect(again.created).toHaveLength(0);
    expect(again.skipped).toHaveLength(1);
    await Promise.all([
      generateMonthlyInvoices(db, "2026-12", actor, TODAY),
      generateMonthlyInvoices(db, "2026-12", actor, TODAY),
      generateMonthlyInvoices(db, "2026-12", actor, TODAY),
    ]);
    expect(await db.invoice.count({ where: { period: "2026-12" } })).toBe(1);
    const tenant = await db.tenant.findFirstOrThrow();
    await expect(
      createManualInvoice(
        db,
        {
          tenantId: tenant.id,
          period: "2026-12",
          rentAmount: 1,
          dueDate: "2026-12-10",
          additionalCharges: 0,
          additionalChargesNote: "",
          discount: 0,
          discountNote: "",
          notes: "",
        },
        actor,
        TODAY,
      ),
    ).rejects.toThrow(/sudah ada/);
  });

  it("perubahan harga sewa tidak mengubah tagihan lama, berlaku untuk periode berikutnya", async () => {
    const { tenant, invoice } = await setupTenantWithInvoice();
    await changeRent(db, tenant.id, { amount: 1_750_000, effectivePeriod: "2027-01", note: "" }, actor, TODAY);
    expect((await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).totalAmount).toBe(1_500_000);
    const jan = await generateMonthlyInvoices(db, "2027-01", actor, TODAY);
    expect(jan.created[0].total).toBe(1_750_000);
  });

  it("tagihan terlambat terdeteksi dari jatuh tempo", async () => {
    const { invoice } = await setupTenantWithInvoice();
    expect(displayInvoiceStatus(invoice, "2026-12-10")).toBe("BELUM_DIBAYAR");
    expect(displayInvoiceStatus(invoice, "2026-12-11")).toBe("TERLAMBAT");
  });

  it("biaya tambahan & potongan dihitung, dan tagihan berpembayaran tidak bisa dibatalkan", async () => {
    const { invoice } = await setupTenantWithInvoice();
    const adj = await adjustInvoice(
      db,
      invoice.id,
      { additionalCharges: 100_000, additionalChargesNote: "Listrik", discount: 50_000, discountNote: "", notes: "" },
      actor,
    );
    expect(adj.totalAmount).toBe(1_550_000);
    await recordPayment(db, pay(invoice.id, 100_000), actor, TZ);
    await expect(cancelInvoice(db, invoice.id, { reason: "salah buat" }, actor)).rejects.toThrow(/pembayaran/);
  });
});

describe("Pembayaran & kwitansi", () => {
  it("5. pembayaran penuh membuat tagihan lunas", async () => {
    const { invoice } = await setupTenantWithInvoice();
    const res = await recordPayment(db, pay(invoice.id, 1_500_000), actor, TZ);
    const inv = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(inv.status).toBe("LUNAS");
    expect(inv.amountPaid).toBe(1_500_000);
    const p = await db.payment.findUniqueOrThrow({ where: { id: res.paymentId } });
    expect(p.receiptNumber).toBe("KW/202612/0001");
    expect(p.transactionNumber).toBe("TRX-20261205-0001");
    expect(p.statusAfter).toBe("LUNAS");
    expect(p.balanceAfter).toBe(0);
  });

  it("6. pembayaran sebagian TIDAK menandai lunas; kelebihan bayar ditolak", async () => {
    const { invoice } = await setupTenantWithInvoice();
    await recordPayment(db, pay(invoice.id, 500_000), actor, TZ);
    let inv = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(inv.status).toBe("SEBAGIAN");
    await expect(recordPayment(db, pay(invoice.id, 1_000_001), actor, TZ)).rejects.toThrow(/melebihi sisa/);
    await recordPayment(db, pay(invoice.id, 1_000_000), actor, TZ);
    inv = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(inv.status).toBe("LUNAS");
    await expect(recordPayment(db, pay(invoice.id, 1), actor, TZ)).rejects.toThrow(/lunas/);
  });

  it("7. sisa tagihan dihitung benar setelah setiap pembayaran", async () => {
    const { invoice } = await setupTenantWithInvoice();
    const a = await recordPayment(db, pay(invoice.id, 400_000), actor, TZ);
    const b = await recordPayment(db, pay(invoice.id, 350_000), actor, TZ);
    const pa = await db.payment.findUniqueOrThrow({ where: { id: a.paymentId } });
    const pb = await db.payment.findUniqueOrThrow({ where: { id: b.paymentId } });
    expect([pa.paidBefore, pa.balanceAfter]).toEqual([0, 1_100_000]);
    expect([pb.paidBefore, pb.balanceAfter]).toEqual([400_000, 750_000]);
    const inv = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(inv.totalAmount - inv.amountPaid).toBe(750_000);
  });

  it("8. cetak ulang kwitansi tidak membuat transaksi baru", async () => {
    const { invoice } = await setupTenantWithInvoice();
    const res = await recordPayment(db, pay(invoice.id, 500_000), actor, TZ);
    await recordPayment(db, pay(invoice.id, 200_000), actor, TZ);
    const before = await db.payment.count();
    const r1 = await getReceipt(db, res.paymentId);
    const r2 = await getReceipt(db, res.paymentId);
    expect(await db.payment.count()).toBe(before);
    expect(r1?.receiptNumber).toBe(r2?.receiptNumber);
    // Kwitansi memakai snapshot saat transaksi, bukan kondisi terbaru.
    expect(r2?.balanceAfter).toBe(1_000_000);
    expect(r2?.statusAfter).toBe("SEBAGIAN");
  });

  it("14. transaksi yang sama tidak diproses dua kali (klik ganda / jaringan mengulang)", async () => {
    const { invoice } = await setupTenantWithInvoice();
    const input = pay(invoice.id, 500_000);
    const first = await recordPayment(db, input, actor, TZ);
    const second = await recordPayment(db, input, actor, TZ);
    expect(second.duplicate).toBe(true);
    expect(second.paymentId).toBe(first.paymentId);
    const concurrentInput = pay(invoice.id, 300_000);
    const results = await Promise.all([
      recordPayment(db, concurrentInput, actor, TZ),
      recordPayment(db, concurrentInput, actor, TZ),
      recordPayment(db, concurrentInput, actor, TZ),
    ]);
    expect(new Set(results.map((r) => r.paymentId)).size).toBe(1);
    expect(await db.payment.count()).toBe(2);
    expect((await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).amountPaid).toBe(800_000);
    // Dua pembayaran berbeda bersamaan yang totalnya melebihi sisa: hanya satu yang lolos.
    const settled = await Promise.allSettled([
      recordPayment(db, pay(invoice.id, 700_000), actor, TZ),
      recordPayment(db, pay(invoice.id, 700_000), actor, TZ),
    ]);
    expect(settled.filter((s) => s.status === "fulfilled")).toHaveLength(1);
    expect((await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).amountPaid).toBe(1_500_000);
  });

  it("15. pembatalan pembayaran menyimpan transaksi asli + jejak audit", async () => {
    const { invoice } = await setupTenantWithInvoice();
    const res = await recordPayment(db, pay(invoice.id, 1_500_000), actor, TZ);
    const rev = await reversePayment(db, { paymentId: res.paymentId, reason: "Salah input nominal", idempotencyKey: key("rev") }, actor, TZ);
    const original = await db.payment.findUniqueOrThrow({ where: { id: res.paymentId } });
    const reversal = await db.payment.findUniqueOrThrow({ where: { id: rev.paymentId } });
    expect(original.amount).toBe(1_500_000); // transaksi asli utuh
    expect(reversal.kind).toBe("PEMBATALAN");
    expect(reversal.amount).toBe(-1_500_000);
    expect(reversal.reversalOfId).toBe(original.id);
    const inv = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(inv.amountPaid).toBe(0);
    expect(inv.status).toBe("BELUM_DIBAYAR");
    await expect(
      reversePayment(db, { paymentId: res.paymentId, reason: "Dua kali", idempotencyKey: key("rev") }, actor, TZ),
    ).rejects.toThrow(/sudah dibatalkan/);
    expect(await db.activityLog.count({ where: { action: "PAYMENT_REVERSE" } })).toBe(1);
    // Database menolak mengubah atau menghapus transaksi & log.
    await expect(db.payment.update({ where: { id: original.id }, data: { amount: 1 } })).rejects.toThrow();
    await expect(db.payment.delete({ where: { id: original.id } })).rejects.toThrow();
    await expect(db.activityLog.deleteMany({})).rejects.toThrow();
  });
});

describe("Laporan keuangan", () => {
  it("9 & 10. pemasukan bulanan = uang diterima saja; tagihan belum dibayar tidak dihitung", async () => {
    const { invoice } = await setupTenantWithInvoice();
    const room2 = await createRoom(db, roomInput("102", 1_200_000), actor);
    await createTenant(db, tenantInput(room2.id, { fullName: "Rina", phone: "081299998888", monthlyRent: 1_200_000 }), actor);
    await generateMonthlyInvoices(db, "2026-12", actor, TODAY); // tagihan Rina 1,2 jt — belum dibayar
    await recordPayment(db, pay(invoice.id, 600_000, { paidDate: "2026-12-02" }), actor, TZ);
    // 30 Nov 23.30 WIB = masih November (zona waktu Asia/Jakarta)
    const nov = await db.invoice.create({
      data: {
        number: "INV/MANUAL/1",
        tenantId: invoice.tenantId,
        roomId: invoice.roomId,
        period: "2026-11",
        invoiceDate: new Date("2026-11-01"),
        dueDate: new Date("2026-11-10"),
        rentAmount: 1_500_000,
        totalAmount: 1_500_000,
      },
    });
    await recordPayment(db, pay(nov.id, 1_500_000, { paidDate: "2026-11-30", paidTime: "23:30" }), actor, TZ);

    expect(await sumIncome(db, "2026-12-01", "2026-12-31", TZ)).toBe(600_000);
    expect(await sumIncome(db, "2026-11-01", "2026-11-30", TZ)).toBe(1_500_000);
    const report = await buildReport(db, { from: "2026-12-01", to: "2026-12-31", label: "Des", preset: "kustom" }, TZ);
    expect(report.summary.income).toBe(600_000);
    expect(report.summary.billedInPeriods).toBe(2_700_000); // ditagih ≠ pemasukan
    expect(report.summary.outstanding).toBe(900_000 + 1_200_000);
  });

  it("11. menghitung pengeluaran (yang dihapus tidak dihitung, koreksi tercatat)", async () => {
    const base = { category: "LISTRIK" as const, description: "Token listrik", method: "TUNAI" as const, notes: "" };
    const e1 = await createExpense(db, { ...base, date: "2026-12-03", amount: 300_000 }, null, actor);
    await createExpense(db, { ...base, date: "2026-12-04", amount: 150_000, category: "AIR", description: "PDAM" }, null, actor);
    const e3 = await createExpense(db, { ...base, date: "2026-12-05", amount: 999_000 }, null, actor);
    await createExpense(db, { ...base, date: "2026-11-28", amount: 70_000 }, null, actor);
    await deleteExpense(db, e3.id, { reason: "Tercatat dua kali" }, actor);
    await updateExpense(db, e1.id, { ...base, date: "2026-12-03", amount: 350_000, correctionReason: "Salah ketik" }, undefined, actor);
    expect(await sumExpenses(db, "2026-12-01", "2026-12-31")).toBe(500_000);
    expect(await db.expense.count()).toBe(4); // tidak ada yang benar-benar dihapus
    const log = await db.activityLog.findFirstOrThrow({ where: { action: "EXPENSE_UPDATE" } });
    expect(JSON.stringify(log.details)).toContain("300000");
  });

  it("12. arus kas bersih = pemasukan − pengeluaran (pembatalan mengurangi pemasukan)", async () => {
    const { invoice } = await setupTenantWithInvoice();
    const p = await recordPayment(db, pay(invoice.id, 1_000_000), actor, TZ);
    await recordPayment(db, pay(invoice.id, 200_000), actor, TZ);
    await reversePayment(db, { paymentId: p.paymentId, reason: "Uang palsu", idempotencyKey: key("rev") }, actor, TZ);
    await createExpense(
      db,
      { date: "2026-12-01", category: "INTERNET", description: "Wifi", amount: 350_000, method: "TRANSFER", notes: "" },
      null,
      actor,
    );
    const flow = await cashFlow(db, "2026-12-01", "2026-12-31", TZ);
    expect(flow).toEqual({ income: 200_000, expenses: 350_000, net: -150_000 });
  });

  it("rentang laporan 'bulan lalu' & 'tahun' terbentuk benar", () => {
    const r = resolveRange({ rentang: "tahun", tahun: "2026" }, TZ);
    expect([r.from, r.to]).toEqual(["2026-01-01", "2026-12-31"]);
    const k = resolveRange({ rentang: "kustom", dari: "2026-12-31", sampai: "2026-12-01" }, TZ);
    expect([k.from, k.to]).toEqual(["2026-12-01", "2026-12-31"]);
  });
});

describe("Penghuni keluar", () => {
  it("13. penghuni keluar: riwayat tetap, kamar kosong, tidak ditagih lagi", async () => {
    const { tenant, invoice, room } = await setupTenantWithInvoice();
    const p = await recordPayment(db, pay(invoice.id, 1_000_000), actor, TZ);
    const res = await moveOutTenant(db, tenant.id, { moveOutDate: "2026-12-20", note: "Lulus kuliah" }, actor);
    expect(res.outstandingAmount).toBe(500_000);
    const t = await db.tenant.findUniqueOrThrow({ where: { id: tenant.id } });
    expect(t.status).toBe("KELUAR");
    expect(t.roomId).toBeNull();
    expect(await db.invoice.count({ where: { tenantId: tenant.id } })).toBe(1);
    expect(await db.payment.count({ where: { tenantId: tenant.id } })).toBe(1);
    expect(await getReceipt(db, p.paymentId)).not.toBeNull();
    const occ = await db.occupancy.findFirstOrThrow({ where: { tenantId: tenant.id } });
    expect(fromDbDate(occ.endDate!)).toBe("2026-12-20");
    expect((await db.room.findUniqueOrThrow({ where: { id: room.id } })).status).toBe("KOSONG");
    const jan = await generateMonthlyInvoices(db, "2027-01", actor, TODAY);
    expect(jan.created).toHaveLength(0);
    // Kamar bisa ditempati penghuni baru.
    await createTenant(db, tenantInput(room.id, { fullName: "Penghuni Baru", moveInDate: "2026-12-21" }), actor);
  });
});

describe("DP / uang muka sebelum masuk", () => {
  const dp = (over: Record<string, unknown> = {}) => ({
    amount: 500_000,
    method: "TRANSFER" as const,
    paidDate: "2026-11-20",
    paidTime: "14:00",
    notes: "transfer BCA",
    idempotencyKey: key("dp"),
    ...over,
  });

  it("DP November untuk penghuni yang masuk Desember: tagihan Desember dibuat, DP masuk laporan November", async () => {
    const room = await createRoom(db, roomInput("101"), actor);
    const tenant = await createTenant(
      db,
      tenantInput(room.id, { moveInDate: "2026-12-01", downPayment: dp() }),
      actor,
      TZ,
    );
    expect(tenant.downPaymentId).not.toBeNull();

    const invoices = await db.invoice.findMany({ where: { tenantId: tenant.id } });
    expect(invoices).toHaveLength(1);
    expect(invoices[0].period).toBe("2026-12");
    expect(invoices[0].amountPaid).toBe(500_000);
    expect(invoices[0].status).toBe("SEBAGIAN");
    expect(fromDbDate(invoices[0].dueDate)).toBe("2026-12-10"); // tanggal jatuh tempo penghuni (10) ≥ tanggal masuk


    const payment = await db.payment.findUniqueOrThrow({ where: { id: tenant.downPaymentId! } });
    expect(payment.isDownPayment).toBe(true);
    expect(payment.receiptNumber).toMatch(/^KW\/202611\//);
    expect(payment.balanceAfter).toBe(1_000_000);

    expect(await sumIncome(db, "2026-11-01", "2026-11-30", TZ)).toBe(500_000);
    expect(await sumIncome(db, "2026-12-01", "2026-12-31", TZ)).toBe(0);

    // Tagihan bulanan Desember tidak dibuat dua kali; pelunasan dicatat di tagihan yang sama.
    const gen = await generateMonthlyInvoices(db, "2026-12", actor, TODAY);
    expect(gen.created).toHaveLength(0);
    await recordPayment(db, pay(invoices[0].id, 1_000_000), actor, TZ);
    const after = await db.invoice.findUniqueOrThrow({ where: { id: invoices[0].id } });
    expect(after.status).toBe("LUNAS");
    expect(await sumIncome(db, "2026-12-01", "2026-12-31", TZ)).toBe(1_000_000);

    const logs = await db.activityLog.findMany({ where: { action: "PAYMENT_CREATE" } });
    expect(logs.some((l) => l.description.includes("DP / uang muka"))).toBe(true);
  });

  it("jatuh tempo bulan pertama tidak sebelum tanggal masuk; pembatalan DP tetap tertandai DP", async () => {
    const room = await createRoom(db, roomInput("102"), actor);
    const t = await createTenant(db, tenantInput(room.id, { moveInDate: "2026-12-15", downPayment: dp() }), actor, TZ);
    const inv = await db.invoice.findFirstOrThrow({ where: { tenantId: t.id } });
    expect(fromDbDate(inv.dueDate)).toBe("2026-12-15"); // jatuh tempo tgl 10 digeser ke tanggal masuk
    expect(displayInvoiceStatus(inv, "2026-12-13")).toBe("SEBAGIAN"); // bukan "Terlambat" sebelum masuk

    const rev = await reversePayment(db, { paymentId: t.downPaymentId!, reason: "tes pembatalan DP", idempotencyKey: key("rev") }, actor, TZ);
    const r = await db.payment.findUniqueOrThrow({ where: { id: rev.paymentId } });
    expect(r.isDownPayment).toBe(true);
    const after = await db.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    expect(after.status).toBe("BELUM_DIBAYAR");
  });

  it("DP ditolak bila setelah tanggal masuk atau melebihi sewa bulan pertama, dan penghuni tidak ikut tersimpan", async () => {
    const room = await createRoom(db, roomInput("101"), actor);
    await expect(
      createTenant(db, tenantInput(room.id, { moveInDate: "2026-12-01", downPayment: dp({ paidDate: "2026-12-02" }) }), actor, TZ),
    ).rejects.toThrow(/setelah tanggal masuk/);
    await expect(
      createTenant(db, tenantInput(room.id, { moveInDate: "2026-12-01", downPayment: dp({ amount: 2_000_000 }) }), actor, TZ),
    ).rejects.toThrow(/melebihi sewa bulan pertama/);
    expect(await db.tenant.count()).toBe(0);
    expect(await db.payment.count()).toBe(0);
  });

  it("pembayaran biasa bisa ditandai DP, dan pembatalannya tetap tertandai DP", async () => {
    const { invoice } = await setupTenantWithInvoice();
    const res = await recordPayment(db, pay(invoice.id, 300_000, { isDownPayment: true, paidDate: "2026-11-25" }), actor, TZ);
    const p = await db.payment.findUniqueOrThrow({ where: { id: res.paymentId } });
    expect(p.isDownPayment).toBe(true);
    const rev = await reversePayment(db, { paymentId: p.id, reason: "salah catat", idempotencyKey: key("rev") }, actor, TZ);
    const r = await db.payment.findUniqueOrThrow({ where: { id: rev.paymentId } });
    expect(r.kind).toBe("PEMBATALAN");
    expect(r.isDownPayment).toBe(true);
  });
});
