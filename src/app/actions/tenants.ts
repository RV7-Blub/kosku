"use server";

import { prisma } from "@/lib/db";
import { runAction } from "@/lib/action";
import { formatRupiah } from "@/lib/money";
import {
  changeRent,
  createTenant,
  deleteTenant,
  moveOutTenant,
  transferRoom,
  updateTenant,
} from "@/lib/services/tenants";
import type {
  MoveOutInput,
  RentChangeInput,
  RoomTransferInput,
  TenantCreateInput,
  TenantUpdateInput,
} from "@/lib/validation";

export async function createTenantAction(input: TenantCreateInput) {
  return runAction(
    async ({ actor, tz }) => {
      const t = await createTenant(prisma, input, actor, tz);
      return { id: t.id, downPaymentId: t.downPaymentId };
    },
    { message: input?.downPayment ? "Penghuni ditambahkan dan DP dicatat." : "Penghuni berhasil ditambahkan." },
  );
}

export async function updateTenantAction(id: number, input: TenantUpdateInput) {
  return runAction(async ({ actor }) => {
    await updateTenant(prisma, id, input, actor);
    return { id };
  }, { message: "Data penghuni disimpan." });
}

export async function changeRentAction(id: number, input: RentChangeInput) {
  return runAction(async ({ actor, today }) => {
    const res = await changeRent(prisma, id, input, actor, today);
    return res;
  });
}

export async function transferRoomAction(id: number, input: RoomTransferInput) {
  return runAction(({ actor }) => transferRoom(prisma, id, input, actor), { message: "Penghuni berhasil dipindahkan." });
}

export async function moveOutAction(id: number, input: MoveOutInput) {
  return runAction(async ({ actor }) => {
    const res = await moveOutTenant(prisma, id, input, actor);
    return {
      ...res,
      note:
        res.outstandingCount > 0
          ? `Masih ada ${res.outstandingCount} tagihan belum lunas (sisa ${formatRupiah(res.outstandingAmount)}).`
          : null,
    };
  });
}

export async function deleteTenantAction(id: number) {
  return runAction(({ actor }) => deleteTenant(prisma, id, actor));
}
