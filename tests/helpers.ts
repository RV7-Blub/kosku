import { inject } from "vitest";
import { createPrismaClient, type Db } from "@/lib/db";
import type { Actor } from "@/lib/services/common";

export function testDb(): Db {
  return createPrismaClient(inject("testDbUrl"));
}

/** Kosongkan semua tabel (TRUNCATE tidak memicu trigger append-only per baris). */
export async function resetDb(db: Db) {
  await db.$executeRawUnsafe(`
    TRUNCATE TABLE "Payment", "Invoice", "Occupancy", "TenantRentRate", "Tenant", "Room",
      "Expense", "ActivityLog", "Session", "User", "AppSettings", "Counter"
    RESTART IDENTITY CASCADE`);
}

export async function createActor(db: Db): Promise<Actor> {
  const user = await db.user.create({
    data: { name: "Ibu Pemilik", username: "pemilik", passwordHash: "x", role: "PEMILIK" },
  });
  return { id: user.id, name: user.name, ip: "127.0.0.1" };
}

let keyCounter = 0;
export function key(label = "k") {
  keyCounter++;
  return `${label}-${Date.now()}-${keyCounter}-test-idempotency`;
}

export const TZ = "Asia/Jakarta";
