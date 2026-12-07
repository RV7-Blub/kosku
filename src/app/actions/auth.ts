"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { createSession, destroySession, getActor, getClientIp } from "@/lib/auth";
import { AppError, toActionError, type ActionResult } from "@/lib/errors";
import { loginSchema, setupSchema, type LoginInput, type SetupInput } from "@/lib/validation";
import { authenticate, hasAnyUser, setupFirstOwner } from "@/lib/services/users";
import { logActivity } from "@/lib/services/common";
import { checkLoginAllowed, recordLoginFailure, resetLoginFailures } from "@/lib/rate-limit";

export async function loginAction(raw: LoginInput): Promise<ActionResult> {
  try {
    const input = loginSchema.parse(raw);
    const ip = (await getClientIp()) ?? "unknown";
    const keys = [`ip:${ip}`, `user:${input.username}`];
    for (const k of keys) {
      const check = checkLoginAllowed(k);
      if (!check.allowed) {
        throw new AppError(`Terlalu banyak percobaan masuk. Silakan coba lagi dalam ${check.retryAfterMin} menit.`);
      }
    }
    const user = await authenticate(prisma, input.username, input.password);
    if (!user) {
      keys.forEach((k) => recordLoginFailure(k));
      await logActivity(prisma, null, {
        action: "LOGIN_FAILED",
        entityType: "AUTH",
        description: `Percobaan masuk gagal untuk nama pengguna "${input.username.slice(0, 50)}"`,
        details: { ip },
      });
      throw new AppError("Nama pengguna atau kata sandi salah.");
    }
    keys.forEach((k) => resetLoginFailures(k));
    await createSession(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await logActivity(prisma, { id: user.id, name: user.name, ip }, {
      action: "LOGIN",
      entityType: "AUTH",
      entityId: user.id,
      description: `${user.name} masuk ke aplikasi`,
    });
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}

export async function logoutAction() {
  const actor = await getActor();
  if (actor) {
    await logActivity(prisma, actor, {
      action: "LOGOUT",
      entityType: "AUTH",
      entityId: actor.id,
      description: `${actor.name} keluar dari aplikasi`,
    });
  }
  await destroySession();
  redirect("/login");
}

export async function setupAction(raw: SetupInput): Promise<ActionResult> {
  try {
    setupSchema.parse(raw);
    if (await hasAnyUser(prisma)) throw new AppError("Akun pemilik sudah dibuat. Silakan masuk.");
    const user = await setupFirstOwner(prisma, raw, process.env.SETUP_TOKEN, await getClientIp());
    await createSession(user.id);
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}
