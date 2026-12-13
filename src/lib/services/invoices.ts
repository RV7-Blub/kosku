import type { Db, DbOrTx, Tx } from "../db";
import { AppError, isUniqueViolation } from "../errors";
import { dueDateForPeriod, formatPeriod, fromDbDate, periodEndISO, periodOf, toDbDate } from "../dates";
import { formatRupiah } from "../money";
import type { InvoiceDisplayStatus, InvoiceStatusValue } from "../labels";
import {
  cancelSchema,
  emptyToNull,
  generateInvoicesSchema,
  invoiceAdjustSchema,
  manualInvoiceSchema,
  type CancelInput,
  type InvoiceAdjustInput,
  type ManualInvoiceInput,
} from "../validation";
import { logActivity, nextSequence, seq, type Actor } from "./common";
import { rentForPeriod } from "./tenants";

/** Status dasar dari total & jumlah terbayar. Sebagian TIDAK pernah dianggap lunas. */
export function computeInvoiceStatus(totalAmount: number, amountPaid: number): Exclude<InvoiceStatusValue, "BATAL"> {
  if (amountPaid >= totalAmount) return "LUNAS";
  if (amountPaid <= 0) return "BELUM_DIBAYAR";
  return "SEBAGIAN";
}

/** Status yang ditampilkan: tagihan belum lunas yang lewat jatuh tempo = TERLAMBAT. */
export function displayInvoiceStatus(
  inv: { status: InvoiceStatusValue; dueDate: Date | string },
  today: string,
): InvoiceDisplayStatus {
  if (inv.status === "BATAL" || inv.status === "LUNAS") return inv.status;
  const due = typeof inv.dueDate === "string" ? inv.dueDate : fromDbDate(inv.dueDate);
  if (due < today) return "TERLAMBAT";
  return inv.status;
}

export function outstandingOf(inv: { totalAmount: number; amountPaid: number; status: string }) {
  if (inv.status === "BATAL") return 0;
  return Math.max(0, inv.totalAmount - inv.amountPaid);
}

/** Kunci baris tagihan sampai transaksi selesai (mencegah dua pembayaran bersamaan). */
export async function lockInvoice(tx: Tx, invoiceId: number) {
  await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${invoiceId} FOR UPDATE`;
  const inv = await tx.invoice.findUnique({ where: { id: invoiceId } });
  if (!inv) throw new AppError("Tagihan tidak ditemukan.");
  return inv;
}

/** Hitung ulang jumlah terbayar dari transaksi pembayaran, lalu perbarui status. */
export async function recalcInvoice(tx: Tx, invoiceId: number) {
  const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
  const agg = await tx.payment.aggregate({ where: { invoiceId }, _sum: { amount: true } });
  const paid = agg._sum.amount ?? 0;
  if (paid < 0 || paid > inv.totalAmount) {
    throw new AppError("Jumlah pembayaran tidak sesuai dengan total tagihan.");
  }
  const status = inv.status === "BATAL" ? "BATAL" : computeInvoiceStatus(inv.totalAmount, paid);
  return tx.invoice.update({ where: { id: invoiceId }, data: { amountPaid: paid, status } });
}

export async function invoiceNumber(tx: Tx, period: string) {
  const ym = period.replace("-", "");
  const n = await nextSequence(tx, `INV-${ym}`);
  return `INV/${ym}/${seq(n)}`;
}

async function findActiveInvoice(db: DbOrTx, tenantId: number, period: string) {
  return db.invoice.findFirst({ where: { tenantId, period, status: { not: "BATAL" } } });
}

export type GenerateResult = {
  period: string;
  created: { id: number; number: string; tenantName: string; roomNumber: string; total: number }[];
  skipped: { tenantName: string; reason: string }[];
};

/**
 * Buat tagihan bulanan untuk semua penghuni aktif. Aman diulang (idempoten):
 * penghuni yang sudah punya tagihan pada periode itu dilewati. Unique index parsial
 * di database menjadi pengaman terakhir bila dua proses berjalan bersamaan.
 */
export async function generateMonthlyInvoices(
  db: Db,
  rawPeriod: string,
  actor: Actor,
  today: string,
): Promise<GenerateResult> {
  const { period } = generateInvoicesSchema.parse({ period: rawPeriod });
  const periodEnd = toDbDate(periodEndISO(period));

  const tenants = await db.tenant.findMany({
    where: { status: "AKTIF", roomId: { not: null }, moveInDate: { lte: periodEnd } },
    include: { room: true },
    orderBy: [{ room: { number: "asc" } }, { fullName: "asc" }],
  });

  const result: GenerateResult = { period, created: [], skipped: [] };

  for (const t of tenants) {
    if (!t.room) continue;
    const existing = await findActiveInvoice(db, t.id, period);
    if (existing) {
      result.skipped.push({ tenantName: t.fullName, reason: `Sudah ada (${existing.number})` });
      continue;
    }
    try {
      const inv = await db.$transaction(async (tx) => {
        const rent = await rentForPeriod(tx, t.id, period);
        return tx.invoice.create({
          data: {
            number: await invoiceNumber(tx, period),
            tenantId: t.id,
            roomId: t.room!.id,
            period,
            invoiceDate: toDbDate(today),
            dueDate: toDbDate(dueDateForPeriod(period, t.dueDay)),
            rentAmount: rent,
            totalAmount: rent,
            status: computeInvoiceStatus(rent, 0),
            createdById: actor.id,
          },
        });
      });
      result.created.push({
        id: inv.id,
        number: inv.number,
        tenantName: t.fullName,
        roomNumber: t.room.number,
        total: inv.totalAmount,
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        result.skipped.push({ tenantName: t.fullName, reason: "Sudah ada (dibuat bersamaan)" });
        continue;
      }
      throw err;
    }
  }

  await logActivity(db, actor, {
    action: "INVOICE_GENERATE",
    entityType: "INVOICE",
    entityId: null,
    description: `Membuat tagihan ${formatPeriod(period)}: ${result.created.length} baru, ${result.skipped.length} dilewati`,
    details: {
      period,
      dibuat: result.created.map((c) => c.number),
      dilewati: result.skipped,
    },
  });
  return result;
}

/** Buat satu tagihan secara manual (mis. untuk periode tertentu atau dengan biaya tambahan). */
export async function createManualInvoice(db: Db, raw: ManualInvoiceInput, actor: Actor, today: string) {
  const input = manualInvoiceSchema.parse(raw);
  const total = input.rentAmount + input.additionalCharges - input.discount;
  if (total < 0) throw new AppError("Potongan lebih besar dari jumlah tagihan.");
  try {
    return await db.$transaction(async (tx) => {
      const tenant = await tx.tenant.findUnique({ where: { id: input.tenantId } });
      if (!tenant) throw new AppError("Penghuni tidak ditemukan.");
      const moveInPeriod = periodOf(fromDbDate(tenant.moveInDate));
      if (input.period < moveInPeriod) throw new AppError("Periode tagihan sebelum penghuni masuk.");
      if (tenant.status === "KELUAR" && tenant.moveOutDate && input.period > periodOf(fromDbDate(tenant.moveOutDate))) {
        throw new AppError("Penghuni sudah keluar sebelum periode ini, jadi tidak bisa ditagih.");
      }
      const dup = await findActiveInvoice(tx, tenant.id, input.period);
      if (dup) {
        throw new AppError(`Tagihan ${formatPeriod(input.period)} untuk ${tenant.fullName} sudah ada (${dup.number}).`);
      }
      // Kamar yang ditempati pada periode tersebut.
      const occ = await tx.occupancy.findFirst({
        where: {
          tenantId: tenant.id,
          startDate: { lte: toDbDate(periodEndISO(input.period)) },
        },
        orderBy: { startDate: "desc" },
      });
      const roomId = occ?.roomId ?? tenant.roomId;
      if (!roomId) throw new AppError("Kamar penghuni untuk periode ini tidak ditemukan.");

      const inv = await tx.invoice.create({
        data: {
          number: await invoiceNumber(tx, input.period),
          tenantId: tenant.id,
          roomId,
          period: input.period,
          invoiceDate: toDbDate(today),
          dueDate: toDbDate(input.dueDate),
          rentAmount: input.rentAmount,
          additionalCharges: input.additionalCharges,
          additionalChargesNote: emptyToNull(input.additionalChargesNote),
          discount: input.discount,
          discountNote: emptyToNull(input.discountNote),
          totalAmount: total,
          status: computeInvoiceStatus(total, 0),
          notes: emptyToNull(input.notes),
          createdById: actor.id,
        },
      });
      await logActivity(tx, actor, {
        action: "INVOICE_CREATE",
        entityType: "INVOICE",
        entityId: inv.id,
        description: `Membuat tagihan ${inv.number} untuk ${tenant.fullName} (${formatPeriod(input.period)}) sebesar ${formatRupiah(total)}`,
        details: { period: input.period, total, rent: input.rentAmount, additionalCharges: input.additionalCharges, discount: input.discount },
      });
      return inv;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("Tagihan untuk penghuni dan periode ini sudah ada.");
    throw err;
  }
}

/** Saran harga sewa & jatuh tempo untuk form tagihan manual. */
export async function suggestInvoiceValues(db: DbOrTx, tenantId: number, period: string) {
  const tenant = await db.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) return null;
  return { rentAmount: await rentForPeriod(db, tenantId, period), dueDate: dueDateForPeriod(period, tenant.dueDay) };
}

/** Ubah biaya tambahan / potongan. Total baru tidak boleh lebih kecil dari yang sudah dibayar. */
export async function adjustInvoice(db: Db, invoiceId: number, raw: InvoiceAdjustInput, actor: Actor) {
  const input = invoiceAdjustSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const inv = await lockInvoice(tx, invoiceId);
    if (inv.status === "BATAL") throw new AppError("Tagihan yang dibatalkan tidak bisa diubah.");
    const total = inv.rentAmount + input.additionalCharges - input.discount;
    if (total < 0) throw new AppError("Potongan lebih besar dari jumlah tagihan.");
    if (total < inv.amountPaid) {
      throw new AppError(
        `Total baru (${formatRupiah(total)}) lebih kecil dari yang sudah dibayar (${formatRupiah(inv.amountPaid)}). Batalkan pembayaran yang salah terlebih dahulu.`,
      );
    }
    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        additionalCharges: input.additionalCharges,
        additionalChargesNote: emptyToNull(input.additionalChargesNote),
        discount: input.discount,
        discountNote: emptyToNull(input.discountNote),
        notes: emptyToNull(input.notes),
        totalAmount: total,
        status: computeInvoiceStatus(total, inv.amountPaid),
      },
    });
    await logActivity(tx, actor, {
      action: "INVOICE_ADJUST",
      entityType: "INVOICE",
      entityId: invoiceId,
      description: `Mengubah biaya tagihan ${inv.number}: total ${formatRupiah(inv.totalAmount)} → ${formatRupiah(total)}`,
      details: {
        sebelum: { additionalCharges: inv.additionalCharges, discount: inv.discount, total: inv.totalAmount },
        sesudah: { additionalCharges: input.additionalCharges, discount: input.discount, total },
      },
    });
    return updated;
  });
}

/** Batalkan tagihan (misalnya salah buat). Hanya bila tidak ada pembayaran yang masih berlaku. */
export async function cancelInvoice(db: Db, invoiceId: number, raw: CancelInput, actor: Actor) {
  const input = cancelSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const inv = await lockInvoice(tx, invoiceId);
    if (inv.status === "BATAL") throw new AppError("Tagihan ini sudah dibatalkan.");
    if (inv.amountPaid !== 0) {
      throw new AppError("Tagihan ini sudah ada pembayarannya. Batalkan pembayarannya dulu sebelum membatalkan tagihan.");
    }
    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: { status: "BATAL", cancelledAt: new Date(), cancelledById: actor.id, cancelReason: input.reason },
    });
    await logActivity(tx, actor, {
      action: "INVOICE_CANCEL",
      entityType: "INVOICE",
      entityId: invoiceId,
      description: `Membatalkan tagihan ${inv.number}`,
      details: { alasan: input.reason, total: inv.totalAmount },
    });
    return updated;
  });
}
