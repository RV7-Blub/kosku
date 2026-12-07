"use server";

import { prisma } from "@/lib/db";
import { runAction } from "@/lib/action";
import {
  adjustInvoice,
  cancelInvoice,
  createManualInvoice,
  generateMonthlyInvoices,
  suggestInvoiceValues,
} from "@/lib/services/invoices";
import { isValidPeriod } from "@/lib/dates";
import type { InvoiceAdjustInput, ManualInvoiceInput } from "@/lib/validation";

export async function generateInvoicesAction(period: string) {
  return runAction(({ actor, today }) => generateMonthlyInvoices(prisma, period, actor, today));
}

export async function createManualInvoiceAction(input: ManualInvoiceInput) {
  return runAction(async ({ actor, today }) => {
    const inv = await createManualInvoice(prisma, input, actor, today);
    return { id: inv.id };
  }, { message: "Tagihan berhasil dibuat." });
}

export async function suggestInvoiceAction(tenantId: number, period: string) {
  return runAction(async () => {
    if (!Number.isSafeInteger(tenantId) || !isValidPeriod(period)) return null;
    return suggestInvoiceValues(prisma, tenantId, period);
  });
}

export async function adjustInvoiceAction(id: number, input: InvoiceAdjustInput) {
  return runAction(async ({ actor }) => {
    await adjustInvoice(prisma, id, input, actor);
  }, { message: "Biaya tagihan diperbarui." });
}

export async function cancelInvoiceAction(id: number, args: { reason: string }) {
  return runAction(async ({ actor }) => {
    await cancelInvoice(prisma, id, { reason: args?.reason ?? "" }, actor);
  });
}
