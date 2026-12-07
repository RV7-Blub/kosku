import "server-only";
import { getActor } from "./auth";
import { AppError, toActionError, type ActionResult } from "./errors";
import { prisma } from "./db";
import { getTimezone } from "./services/common";
import { todayISO } from "./dates";

export type ActionContext = {
  actor: NonNullable<Awaited<ReturnType<typeof getActor>>>;
  tz: string;
  today: string;
};

/**
 * Bungkus setiap server action: wajib login (dicek di server), zona waktu dari pengaturan,
 * dan semua error diubah menjadi pesan bahasa Indonesia (error tak terduga dicatat ke log).
 */
export async function runAction<T>(
  fn: (ctx: ActionContext) => Promise<T>,
  opts: { ownerOnly?: boolean; message?: string } = {},
): Promise<ActionResult<T>> {
  try {
    const actor = await getActor();
    if (!actor) throw new AppError("Sesi Anda sudah berakhir. Silakan masuk kembali.");
    if (opts.ownerOnly && actor.role !== "PEMILIK") throw new AppError("Hanya pemilik yang boleh melakukan ini.");
    const tz = await getTimezone(prisma);
    const data = await fn({ actor, tz, today: todayISO(tz) });
    return { ok: true, data, message: opts.message };
  } catch (err) {
    return toActionError(err);
  }
}
