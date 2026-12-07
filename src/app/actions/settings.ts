"use server";

import { prisma } from "@/lib/db";
import { runAction } from "@/lib/action";
import { AppError } from "@/lib/errors";
import { emptyToNull, settingsSchema, type PasswordChangeInput, type SettingsInput, type UserCreateInput } from "@/lib/validation";
import { getSettings, logActivity } from "@/lib/services/common";
import { changePassword, createUser, setUserActive } from "@/lib/services/users";
import { saveUpload } from "@/lib/uploads";

export async function updateSettingsAction(raw: SettingsInput) {
  return runAction(
    async ({ actor }) => {
      const input = settingsSchema.parse(raw);
      const before = await getSettings(prisma);
      await prisma.$transaction(async (tx) => {
        await tx.appSettings.update({
          where: { id: 1 },
          data: {
            kosName: input.kosName,
            address: input.address,
            phone: input.phone,
            ownerName: input.ownerName,
            receiptFooter: input.receiptFooter,
            defaultDueDay: input.defaultDueDay,
            timezone: input.timezone,
          },
        });
        const changes: Record<string, { dari: unknown; menjadi: unknown }> = {};
        for (const k of Object.keys(input) as (keyof SettingsInput)[]) {
          if (before[k] !== input[k]) changes[k] = { dari: before[k], menjadi: input[k] };
        }
        await logActivity(tx, actor, {
          action: "SETTINGS_UPDATE",
          entityType: "SETTINGS",
          description: "Mengubah pengaturan kos",
          details: changes as never,
        });
      });
    },
    { ownerOnly: true, message: "Pengaturan disimpan." },
  );
}

export async function updateLogoAction(formData: FormData) {
  return runAction(
    async ({ actor }) => {
      const remove = formData.get("remove") === "1";
      const file = formData.get("logo");
      let logoPath: string | null = null;
      if (!remove) {
        if (!(file instanceof File) || file.size === 0) throw new AppError("Pilih berkas gambar logo terlebih dahulu.");
        logoPath = (await saveUpload(file, "logo", false)).path;
      }
      await prisma.$transaction(async (tx) => {
        await tx.appSettings.update({ where: { id: 1 }, data: { logoPath: emptyToNull(logoPath) } });
        await logActivity(tx, actor, {
          action: "SETTINGS_UPDATE",
          entityType: "SETTINGS",
          description: remove ? "Menghapus logo kos" : "Mengganti logo kos",
        });
      });
    },
    { ownerOnly: true, message: "Logo diperbarui." },
  );
}

export async function changePasswordAction(input: PasswordChangeInput) {
  return runAction(({ actor }) => changePassword(prisma, actor.id, input, actor, actor.sessionHash), {
    message: "Kata sandi berhasil diganti. Perangkat lain otomatis dikeluarkan.",
  });
}

export async function createUserAction(input: UserCreateInput) {
  return runAction(async ({ actor }) => {
    await createUser(prisma, input, actor);
  }, { ownerOnly: true, message: "Pengguna baru ditambahkan." });
}

export async function setUserActiveAction(userId: number, active: boolean) {
  return runAction(({ actor }) => setUserActive(prisma, userId, active, actor), {
    ownerOnly: true,
    message: active ? "Pengguna diaktifkan." : "Pengguna dinonaktifkan.",
  });
}
