import type { Db, Tx } from "../db";
import type { Payment } from "@/generated/prisma/client";
import { AppError, isUniqueViolation } from "../errors";
import { formatPeriod, instantToDateISO, zonedToUtc } from "../dates";
import { formatRupiah } from "../money";
import { paymentSchema, reversalSchema, emptyToNull, type PaymentInput, type ReversalInput } from "../validation";
import { logActivity, nextSequence, seq, type Actor } from "./common";
import { computeInvoiceStatus, lockInvoice } from "./invoices";

export type PaymentResult = { paymentId: number; duplicate: boolean };

async function numbersFor(tx: Tx, paidAt: Date, tz: string, withReceipt: boolean) {
  const dateISO = instantToDateISO(paidAt, tz);
  const ymd = dateISO.replaceAll("-", "");
  const ym = ymd.slice(0, 6);
  const trx = await nextSequence(tx, `TRX-${ymd}`);
  const transactionNumber = `TRX-${ymd}-${seq(trx)}`;
  let receiptNumber: string | null = null;
  if (withReceipt) {
    const kw = await nextSequence(tx, `KW-${ym}`);
    receiptNumber = `KW/${ym}/${seq(kw)}`;
  }
  return { transactionNumber, receiptNumber };
}

export type PaymentEntry = {
  amount: number;
  method: Payment["method"];
  paidAt: Date;
  notes: string | null;
  isDownPayment: boolean;
  idempotencyKey: string;
};

/**
 * Inti pencatatan pembayaran di dalam transaksi yang sudah berjalan. Tagihan dikunci,
 * jumlah dicek terhadap sisa, lalu transaksi uang + snapshot kwitansi + log dibuat.
 * Dipakai oleh pembayaran biasa dan DP saat mendaftarkan penghuni.
 */
export async function insertPayment(tx: Tx, invoiceId: number, entry: PaymentEntry, actor: Actor, tz: string) {
  const inv = await lockInvoice(tx, invoiceId);
  if (inv.status === "BATAL") throw new AppError("Tagihan ini sudah dibatalkan, tidak bisa menerima pembayaran.");
  const balance = inv.totalAmount - inv.amountPaid;
  if (balance <= 0) throw new AppError("Tagihan ini sudah lunas.");
  if (entry.amount > balance) {
    throw new AppError(
      `Jumlah yang dimasukkan (${formatRupiah(entry.amount)}) melebihi sisa tagihan (${formatRupiah(balance)}).`,
    );
  }
  const newPaid = inv.amountPaid + entry.amount;
  const statusAfter = computeInvoiceStatus(inv.totalAmount, newPaid);
  const numbers = await numbersFor(tx, entry.paidAt, tz, true);

  const payment = await tx.payment.create({
    data: {
      ...numbers,
      idempotencyKey: entry.idempotencyKey,
      kind: "PEMBAYARAN",
      isDownPayment: entry.isDownPayment,
      tenantId: inv.tenantId,
      invoiceId: inv.id,
      paidAt: entry.paidAt,
      amount: entry.amount,
      method: entry.method,
      notes: entry.notes,
      invoiceTotal: inv.totalAmount,
      paidBefore: inv.amountPaid,
      balanceAfter: inv.totalAmount - newPaid,
      statusAfter,
      recordedById: actor.id,
    },
  });
  await tx.invoice.update({ where: { id: inv.id }, data: { amountPaid: newPaid, status: statusAfter } });

  const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: inv.tenantId }, select: { fullName: true } });
  const what = entry.isDownPayment ? "DP / uang muka" : "pembayaran";
  await logActivity(tx, actor, {
    action: "PAYMENT_CREATE",
    entityType: "PAYMENT",
    entityId: payment.id,
    description: `Menerima ${what} ${formatRupiah(entry.amount)} dari ${tenant.fullName} untuk tagihan ${inv.number} (${formatPeriod(inv.period)})${statusAfter === "LUNAS" ? " — lunas" : " — sebagian"}`,
    details: {
      transaksi: payment.transactionNumber,
      kwitansi: payment.receiptNumber,
      jumlah: entry.amount,
      sisa: inv.totalAmount - newPaid,
      dp: entry.isDownPayment,
    },
  });
  return payment;
}

/** Tolak tanggal/jam pembayaran di masa depan (toleransi 5 menit untuk selisih jam perangkat). */
export function assertNotFuture(paidAt: Date) {
  if (paidAt.getTime() > Date.now() + 5 * 60_000) {
    throw new AppError("Tanggal/jam pembayaran tidak boleh di masa depan.");
  }
}

/**
 * Catat uang yang BENAR-BENAR diterima untuk sebuah tagihan.
 * - Pembayaran sebagian didukung; tagihan hanya LUNAS bila total terbayar = total tagihan.
 * - Tidak boleh melebihi sisa tagihan.
 * - Idempoten: idempotencyKey yang sama (klik ganda / jaringan mengulang) tidak membuat transaksi baru.
 * - Baris tagihan dikunci (FOR UPDATE) agar dua pembayaran bersamaan tidak melebihi sisa.
 */
export async function recordPayment(db: Db, raw: PaymentInput, actor: Actor, tz: string): Promise<PaymentResult> {
  const input = paymentSchema.parse(raw);

  const existing = await db.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) return { paymentId: existing.id, duplicate: true };

  const paidAt = zonedToUtc(input.paidDate, input.paidTime, tz);
  assertNotFuture(paidAt);

  try {
    return await db.$transaction(async (tx) => {
      const payment = await insertPayment(
        tx,
        input.invoiceId,
        {
          amount: input.amount,
          method: input.method,
          paidAt,
          notes: emptyToNull(input.notes),
          isDownPayment: input.isDownPayment ?? false,
          idempotencyKey: input.idempotencyKey,
        },
        actor,
        tz,
      );
      return { paymentId: payment.id, duplicate: false };
    });
  } catch (err) {
    // Dua permintaan dengan kunci sama berjalan bersamaan: yang kedua mengembalikan transaksi pertama.
    if (isUniqueViolation(err)) {
      const again = await db.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (again) return { paymentId: again.id, duplicate: true };
    }
    throw err;
  }
}

/**
 * Koreksi pembayaran: transaksi asli TIDAK diubah/dihapus. Dibuat transaksi PEMBATALAN
 * bernilai negatif yang menunjuk ke transaksi asli, lalu sisa tagihan dihitung ulang.
 */
export async function reversePayment(db: Db, raw: ReversalInput, actor: Actor, tz: string): Promise<PaymentResult> {
  const input = reversalSchema.parse(raw);
  const existing = await db.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) return { paymentId: existing.id, duplicate: true };

  try {
    return await db.$transaction(async (tx) => {
      const original = await tx.payment.findUnique({
        where: { id: input.paymentId },
        include: { reversedBy: true },
      });
      if (!original) throw new AppError("Pembayaran tidak ditemukan.");
      if (original.kind !== "PEMBAYARAN") throw new AppError("Transaksi pembatalan tidak bisa dibatalkan lagi.");
      if (original.reversedBy) throw new AppError("Pembayaran ini sudah dibatalkan sebelumnya.");

      const inv = await lockInvoice(tx, original.invoiceId);
      const newPaid = inv.amountPaid - original.amount;
      if (newPaid < 0) throw new AppError("Jumlah terbayar tagihan tidak sesuai. Hubungi pengelola sistem.");
      const statusAfter = inv.status === "BATAL" ? "BATAL" : computeInvoiceStatus(inv.totalAmount, newPaid);
      const now = new Date();
      const numbers = await numbersFor(tx, now, tz, false);

      const reversal = await tx.payment.create({
        data: {
          ...numbers,
          idempotencyKey: input.idempotencyKey,
          kind: "PEMBATALAN",
          isDownPayment: original.isDownPayment,
          tenantId: original.tenantId,
          invoiceId: original.invoiceId,
          paidAt: now,
          amount: -original.amount,
          method: original.method,
          notes: input.reason,
          invoiceTotal: inv.totalAmount,
          paidBefore: inv.amountPaid,
          balanceAfter: inv.totalAmount - newPaid,
          statusAfter,
          reversalOfId: original.id,
          recordedById: actor.id,
        },
      });
      await tx.invoice.update({ where: { id: inv.id }, data: { amountPaid: newPaid, status: statusAfter } });
      await logActivity(tx, actor, {
        action: "PAYMENT_REVERSE",
        entityType: "PAYMENT",
        entityId: original.id,
        description: `Membatalkan pembayaran ${original.transactionNumber} (${formatRupiah(original.amount)}) pada tagihan ${inv.number}`,
        details: {
          transaksiAsli: original.transactionNumber,
          kwitansiAsli: original.receiptNumber,
          transaksiPembatalan: reversal.transactionNumber,
          jumlah: original.amount,
          alasan: input.reason,
        },
      });
      return { paymentId: reversal.id, duplicate: false };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      const again = await db.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (again) return { paymentId: again.id, duplicate: true };
      throw new AppError("Pembayaran ini sudah dibatalkan sebelumnya.");
    }
    throw err;
  }
}

/** Data kwitansi. Hanya membaca â€” mencetak ulang tidak pernah membuat transaksi baru. */
export async function getReceipt(db: Db, paymentId: number) {
  const payment = await db.payment.findUnique({
    where: { id: paymentId },
    include: {
      tenant: true,
      invoice: { include: { room: true } },
      recordedBy: { select: { name: true } },
      reversedBy: { select: { transactionNumber: true, paidAt: true, notes: true } },
    },
  });
  if (!payment || payment.kind !== "PEMBAYARAN" || !payment.receiptNumber) return null;
  return payment;
}
export type ReceiptData = NonNullable<Awaited<ReturnType<typeof getReceipt>>>;
