import type { Db } from "../db";
import { AppError } from "../errors";
import { fromDbDate, toDbDate } from "../dates";
import { formatRupiah } from "../money";
import { EXPENSE_CATEGORY_LABEL } from "../labels";
import {
  cancelSchema,
  emptyToNull,
  expenseSchema,
  expenseUpdateSchema,
  type CancelInput,
  type ExpenseInput,
  type ExpenseUpdateInput,
} from "../validation";
import { logActivity, nextSequence, seq, type Actor } from "./common";

export type Attachment = { path: string; name: string; mime: string } | null;

export async function createExpense(db: Db, raw: ExpenseInput, attachment: Attachment, actor: Actor) {
  const input = expenseSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const ym = input.date.slice(0, 7).replace("-", "");
    const n = await nextSequence(tx, `PGL-${ym}`);
    const expense = await tx.expense.create({
      data: {
        number: `PGL/${ym}/${seq(n)}`,
        date: toDbDate(input.date),
        category: input.category,
        description: input.description,
        amount: input.amount,
        method: input.method,
        notes: emptyToNull(input.notes),
        attachmentPath: attachment?.path ?? null,
        attachmentName: attachment?.name ?? null,
        attachmentMime: attachment?.mime ?? null,
        createdById: actor.id,
      },
    });
    await logActivity(tx, actor, {
      action: "EXPENSE_CREATE",
      entityType: "EXPENSE",
      entityId: expense.id,
      description: `Mencatat pengeluaran ${EXPENSE_CATEGORY_LABEL[input.category]}: ${input.description} (${formatRupiah(input.amount)})`,
      details: { nomor: expense.number, tanggal: input.date, jumlah: input.amount, kategori: input.category },
    });
    return expense;
  });
}

/** Koreksi pengeluaran. Nilai sebelum & sesudah disimpan di log aktivitas beserta alasannya. */
export async function updateExpense(
  db: Db,
  id: number,
  raw: ExpenseUpdateInput,
  attachment: Attachment | undefined,
  actor: Actor,
) {
  const input = expenseUpdateSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const before = await tx.expense.findUnique({ where: { id } });
    if (!before) throw new AppError("Pengeluaran tidak ditemukan.");
    if (before.isDeleted) throw new AppError("Pengeluaran yang sudah dihapus tidak bisa diubah.");
    const expense = await tx.expense.update({
      where: { id },
      data: {
        date: toDbDate(input.date),
        category: input.category,
        description: input.description,
        amount: input.amount,
        method: input.method,
        notes: emptyToNull(input.notes),
        ...(attachment !== undefined
          ? {
              attachmentPath: attachment?.path ?? null,
              attachmentName: attachment?.name ?? null,
              attachmentMime: attachment?.mime ?? null,
            }
          : {}),
      },
    });
    const pick = (e: typeof before) => ({
      tanggal: fromDbDate(e.date),
      kategori: e.category,
      keterangan: e.description,
      jumlah: e.amount,
      cara: e.method,
      catatan: e.notes,
      lampiran: e.attachmentName,
    });
    await logActivity(tx, actor, {
      action: "EXPENSE_UPDATE",
      entityType: "EXPENSE",
      entityId: id,
      description: `Mengoreksi pengeluaran ${before.number}${before.amount !== expense.amount ? `: ${formatRupiah(before.amount)} → ${formatRupiah(expense.amount)}` : ""}`,
      details: { alasan: input.correctionReason, sebelum: pick(before), sesudah: pick(expense) },
    });
    return expense;
  });
}

/** Hapus = tandai terhapus (soft delete) + alasan. Data tetap tersimpan untuk jejak audit. */
export async function deleteExpense(db: Db, id: number, raw: CancelInput, actor: Actor) {
  const input = cancelSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const exp = await tx.expense.findUnique({ where: { id } });
    if (!exp) throw new AppError("Pengeluaran tidak ditemukan.");
    if (exp.isDeleted) throw new AppError("Pengeluaran ini sudah dihapus.");
    await tx.expense.update({
      where: { id },
      data: { isDeleted: true, deletedAt: new Date(), deletedById: actor.id, deleteReason: input.reason },
    });
    await logActivity(tx, actor, {
      action: "EXPENSE_DELETE",
      entityType: "EXPENSE",
      entityId: id,
      description: `Menghapus pengeluaran ${exp.number}: ${exp.description} (${formatRupiah(exp.amount)})`,
      details: { alasan: input.reason, jumlah: exp.amount, tanggal: fromDbDate(exp.date) },
    });
  });
}
