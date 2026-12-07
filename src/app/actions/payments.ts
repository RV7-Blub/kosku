"use server";

import { prisma } from "@/lib/db";
import { runAction } from "@/lib/action";
import { recordPayment, reversePayment } from "@/lib/services/payments";
import type { PaymentInput } from "@/lib/validation";

export async function recordPaymentAction(input: PaymentInput) {
  return runAction(({ actor, tz }) => recordPayment(prisma, input, actor, tz));
}

export async function reversePaymentAction(paymentId: number, args: { reason: string; idempotencyKey: string }) {
  return runAction(({ actor, tz }) =>
    reversePayment(prisma, { paymentId, reason: args?.reason ?? "", idempotencyKey: args?.idempotencyKey ?? "" }, actor, tz),
  );
}
