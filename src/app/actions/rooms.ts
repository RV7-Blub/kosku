"use server";

import { prisma } from "@/lib/db";
import { runAction } from "@/lib/action";
import { createRoom, deleteRoom, updateRoom } from "@/lib/services/rooms";
import type { RoomInput } from "@/lib/validation";

export async function createRoomAction(input: RoomInput) {
  return runAction(async ({ actor }) => {
    const room = await createRoom(prisma, input, actor);
    return { id: room.id };
  }, { message: "Kamar berhasil ditambahkan." });
}

export async function updateRoomAction(id: number, input: RoomInput) {
  return runAction(async ({ actor }) => {
    const room = await updateRoom(prisma, id, input, actor);
    return { id: room.id };
  }, { message: "Perubahan kamar disimpan." });
}

export async function deleteRoomAction(id: number) {
  return runAction(({ actor }) => deleteRoom(prisma, id, actor));
}
