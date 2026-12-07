"use server";

import { prisma } from "@/lib/db";
import { runAction } from "@/lib/action";
import { AppError } from "@/lib/errors";
import { createExpense, deleteExpense, updateExpense } from "@/lib/services/expenses";
import { saveUpload } from "@/lib/uploads";

function parseData(formData: FormData) {
  const raw = formData.get("data");
  if (typeof raw !== "string") throw new AppError("Data formulir tidak lengkap.");
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError("Data formulir tidak valid.");
  }
}

function getFile(formData: FormData) {
  const f = formData.get("attachment");
  return f instanceof File && f.size > 0 ? f : null;
}

export async function createExpenseAction(formData: FormData) {
  return runAction(async ({ actor }) => {
    const data = parseData(formData);
    const file = getFile(formData);
    const attachment = file ? await saveUpload(file, "struk") : null;
    const e = await createExpense(prisma, data, attachment, actor);
    return { id: e.id };
  }, { message: "Pengeluaran berhasil dicatat." });
}

export async function updateExpenseAction(id: number, formData: FormData) {
  return runAction(async ({ actor }) => {
    const data = parseData(formData);
    const file = getFile(formData);
    const remove = formData.get("removeAttachment") === "1";
    const attachment = file ? await saveUpload(file, "struk") : remove ? null : undefined;
    await updateExpense(prisma, id, data, attachment, actor);
    return { id };
  }, { message: "Koreksi pengeluaran disimpan." });
}

export async function deleteExpenseAction(id: number, args: { reason: string }) {
  return runAction(({ actor }) => deleteExpense(prisma, id, { reason: args?.reason ?? "" }, actor));
}
