import type { DbOrTx, Tx } from "../db";
import { Prisma } from "@/generated/prisma/client";
import { DEFAULT_TZ } from "../dates";

/** Pengguna yang melakukan aksi. */
export type Actor = { id: number; name: string; ip?: string | null };

export type LogInput = {
  action: string;
  entityType: string;
  entityId?: string | number | null;
  description: string;
  details?: Prisma.InputJsonValue;
};

/** Catat aktivitas (append-only). Panggil di dalam transaksi yang sama dengan perubahan datanya. */
export async function logActivity(db: DbOrTx, actor: Actor | null, input: LogInput) {
  await db.activityLog.create({
    data: {
      userId: actor?.id ?? null,
      userName: actor?.name ?? null,
      ipAddress: actor?.ip ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId == null ? null : String(input.entityId),
      description: input.description,
      details: input.details ?? Prisma.JsonNull,
    },
  });
}

/**
 * Nomor urut atomik. Dijalankan di dalam transaksi: kalau transaksi batal,
 * nomornya ikut batal (tidak ada nomor terlewat karena transaksi gagal).
 */
export async function nextSequence(tx: Tx, key: string): Promise<number> {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "Counter" ("key", "value") VALUES (${key}, 1)
    ON CONFLICT ("key") DO UPDATE SET "value" = "Counter"."value" + 1
    RETURNING "value"`;
  return Number(rows[0].value);
}

export function seq(n: number, width = 4) {
  return String(n).padStart(width, "0");
}

/** Pengaturan aplikasi (dibuat otomatis bila belum ada). */
export async function getSettings(db: DbOrTx) {
  const existing = await db.appSettings.findUnique({ where: { id: 1 } });
  if (existing) return existing;
  return db.appSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}

export async function getTimezone(db: DbOrTx): Promise<string> {
  const s = await db.appSettings.findUnique({ where: { id: 1 }, select: { timezone: true } });
  return s?.timezone || DEFAULT_TZ;
}

export const PAGE_SIZE = 20;

export function pageArgs(page: number | undefined, size = PAGE_SIZE) {
  const p = Math.max(1, Math.floor(page || 1));
  return { skip: (p - 1) * size, take: size, page: p };
}
