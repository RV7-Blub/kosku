import type { Db, DbOrTx, Tx } from "../db";
import { AppError } from "../errors";
import { emptyToNull, roomSchema, type RoomInput } from "../validation";
import { logActivity, type Actor } from "./common";
import { ROOM_STATUS_LABEL } from "../labels";

/**
 * Sesuaikan status kamar dengan penghuni aktif:
 * ada penghuni aktif → TERISI; tidak ada & status TERISI → KOSONG;
 * PERBAIKAN / TIDAK_TERSEDIA yang diatur manual tetap dipertahankan.
 */
export async function syncRoomStatus(tx: DbOrTx, roomId: number) {
  const room = await tx.room.findUnique({ where: { id: roomId }, select: { status: true } });
  if (!room) return;
  const active = await tx.occupancy.count({ where: { roomId, endDate: null } });
  let status = room.status;
  if (active > 0) status = "TERISI";
  else if (room.status === "TERISI") status = "KOSONG";
  if (status !== room.status) await tx.room.update({ where: { id: roomId }, data: { status } });
}

export async function createRoom(db: Db, raw: RoomInput, actor: Actor) {
  const input = roomSchema.parse(raw);
  if (input.status === "TERISI") throw new AppError("Status 'Terisi' diatur otomatis saat penghuni masuk.");
  return db.$transaction(async (tx) => {
    const dup = await tx.room.findUnique({ where: { number: input.number } });
    if (dup) throw new AppError(`Nomor kamar ${input.number} sudah dipakai.`);
    const room = await tx.room.create({
      data: {
        number: input.number,
        name: emptyToNull(input.name),
        monthlyRent: input.monthlyRent,
        status: input.status,
        description: emptyToNull(input.description),
        notes: emptyToNull(input.notes),
      },
    });
    await logActivity(tx, actor, {
      action: "ROOM_CREATE",
      entityType: "ROOM",
      entityId: room.id,
      description: `Menambah kamar ${room.number}`,
      details: { number: room.number, monthlyRent: room.monthlyRent, status: room.status },
    });
    return room;
  });
}

export async function updateRoom(db: Db, id: number, raw: RoomInput, actor: Actor) {
  const input = roomSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const before = await tx.room.findUnique({ where: { id } });
    if (!before) throw new AppError("Kamar tidak ditemukan.");
    const dup = await tx.room.findFirst({ where: { number: input.number, NOT: { id } } });
    if (dup) throw new AppError(`Nomor kamar ${input.number} sudah dipakai.`);

    const occupied = (await tx.occupancy.count({ where: { roomId: id, endDate: null } })) > 0;
    let status = input.status;
    if (occupied) status = "TERISI";
    else if (status === "TERISI") status = "KOSONG";

    const room = await tx.room.update({
      where: { id },
      data: {
        number: input.number,
        name: emptyToNull(input.name),
        monthlyRent: input.monthlyRent,
        status,
        description: emptyToNull(input.description),
        notes: emptyToNull(input.notes),
      },
    });
    const changes: Record<string, { dari: unknown; menjadi: unknown }> = {};
    for (const key of ["number", "name", "monthlyRent", "status", "description", "notes"] as const) {
      if (before[key] !== room[key]) changes[key] = { dari: before[key], menjadi: room[key] };
    }
    await logActivity(tx, actor, {
      action: "ROOM_UPDATE",
      entityType: "ROOM",
      entityId: room.id,
      description: `Mengubah data kamar ${room.number}`,
      details: changes as never,
    });
    return room;
  });
}

/** Hapus kamar hanya bila belum pernah dipakai (tanpa riwayat penghuni/tagihan). */
export async function deleteRoom(db: Db, id: number, actor: Actor) {
  return db.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { id },
      include: { _count: { select: { occupancies: true, invoices: true, currentTenants: true } } },
    });
    if (!room) throw new AppError("Kamar tidak ditemukan.");
    if (room._count.currentTenants > 0 || room._count.occupancies > 0 || room._count.invoices > 0) {
      throw new AppError(
        "Kamar ini punya riwayat penghuni atau tagihan, jadi tidak bisa dihapus agar catatan tetap utuh. " +
          `Ubah statusnya menjadi "${ROOM_STATUS_LABEL.TIDAK_TERSEDIA}" bila kamar tidak dipakai lagi.`,
      );
    }
    await tx.room.delete({ where: { id } });
    await logActivity(tx, actor, {
      action: "ROOM_DELETE",
      entityType: "ROOM",
      entityId: id,
      description: `Menghapus kamar ${room.number}`,
      details: { number: room.number },
    });
  });
}

export type RoomUsability = { ok: true } | { ok: false; reason: string };

export async function checkRoomAvailable(tx: Tx, roomId: number, exceptTenantId?: number): Promise<RoomUsability> {
  const room = await tx.room.findUnique({ where: { id: roomId } });
  if (!room) return { ok: false, reason: "Kamar tidak ditemukan." };
  if (room.status === "PERBAIKAN" || room.status === "TIDAK_TERSEDIA") {
    return { ok: false, reason: `Kamar ${room.number} sedang ${ROOM_STATUS_LABEL[room.status].toLowerCase()}.` };
  }
  const active = await tx.occupancy.findFirst({
    where: { roomId, endDate: null, ...(exceptTenantId ? { NOT: { tenantId: exceptTenantId } } : {}) },
    include: { tenant: { select: { fullName: true } } },
  });
  if (active) return { ok: false, reason: `Kamar ${room.number} masih ditempati ${active.tenant.fullName}.` };
  return { ok: true };
}
