import bcrypt from "bcryptjs";
import { timingSafeEqual } from "node:crypto";
import type { Db } from "../db";
import { AppError, isUniqueViolation } from "../errors";
import {
  passwordChangeSchema,
  setupSchema,
  userCreateSchema,
  type PasswordChangeInput,
  type SetupInput,
  type UserCreateInput,
} from "../validation";
import { logActivity, type Actor } from "./common";

const BCRYPT_COST = 12;

export function hashPassword(plain: string) {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

// Hash palsu untuk menyamakan waktu respon saat nama pengguna tidak ada.
let dummyHash: Promise<string> | null = null;
function getDummyHash() {
  dummyHash ??= bcrypt.hash("belanti-dummy-password", BCRYPT_COST);
  return dummyHash;
}

export async function authenticate(db: Db, username: string, password: string) {
  const user = await db.user.findUnique({ where: { username: username.trim().toLowerCase() } });
  const ok = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !ok || !user.isActive) return null;
  return user;
}

export async function hasAnyUser(db: Db) {
  return (await db.user.count()) > 0;
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Penyiapan akun pemilik pertama. Hanya bisa sekali (saat belum ada pengguna)
 * dan wajib memasukkan SETUP_TOKEN dari file .env server.
 */
export async function setupFirstOwner(db: Db, raw: SetupInput, expectedToken: string | undefined, ip: string | null) {
  const input = setupSchema.parse(raw);
  if (!expectedToken || expectedToken.length < 8) {
    throw new AppError("SETUP_TOKEN belum diatur di server (minimal 8 karakter). Hubungi pengelola sistem.");
  }
  if (!safeEqual(input.setupToken, expectedToken)) throw new AppError("Kode penyiapan salah.");
  const passwordHash = await hashPassword(input.password);
  return db.$transaction(async (tx) => {
    // Kunci tabel agar dua proses penyiapan tidak berjalan bersamaan.
    await tx.$executeRaw`LOCK TABLE "User" IN EXCLUSIVE MODE`;
    if ((await tx.user.count()) > 0) throw new AppError("Akun pemilik sudah dibuat. Silakan masuk.");
    const user = await tx.user.create({
      data: { name: input.name, username: input.username, passwordHash, role: "PEMILIK" },
    });
    await tx.appSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1, ownerName: input.name } });
    await logActivity(tx, { id: user.id, name: user.name, ip }, {
      action: "SETUP",
      entityType: "USER",
      entityId: user.id,
      description: `Penyiapan awal: membuat akun pemilik ${user.username}`,
    });
    return user;
  });
}

export async function createUser(db: Db, raw: UserCreateInput, actor: Actor) {
  const input = userCreateSchema.parse(raw);
  const passwordHash = await hashPassword(input.password);
  try {
    return await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name: input.name, username: input.username, passwordHash, role: input.role },
      });
      await logActivity(tx, actor, {
        action: "USER_CREATE",
        entityType: "USER",
        entityId: user.id,
        description: `Menambah pengguna ${user.username} (${user.role === "PEMILIK" ? "Pemilik" : "Staf"})`,
      });
      return user;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("Nama pengguna sudah dipakai.");
    throw err;
  }
}

export async function setUserActive(db: Db, userId: number, active: boolean, actor: Actor) {
  if (userId === actor.id && !active) throw new AppError("Anda tidak bisa menonaktifkan akun sendiri.");
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError("Pengguna tidak ditemukan.");
    if (!active && user.role === "PEMILIK") {
      const owners = await tx.user.count({ where: { role: "PEMILIK", isActive: true } });
      if (owners <= 1) throw new AppError("Harus ada minimal satu pemilik yang aktif.");
    }
    await tx.user.update({ where: { id: userId }, data: { isActive: active } });
    if (!active) await tx.session.deleteMany({ where: { userId } });
    await logActivity(tx, actor, {
      action: "USER_UPDATE",
      entityType: "USER",
      entityId: userId,
      description: `${active ? "Mengaktifkan" : "Menonaktifkan"} pengguna ${user.username}`,
    });
  });
}

export async function changePassword(db: Db, userId: number, raw: PasswordChangeInput, actor: Actor, keepSessionHash?: string) {
  const input = passwordChangeSchema.parse(raw);
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("Pengguna tidak ditemukan.");
  if (!(await verifyPassword(input.currentPassword, user.passwordHash))) throw new AppError("Kata sandi lama salah.");
  const passwordHash = await hashPassword(input.newPassword);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    // Keluarkan sesi lain (perangkat lain) demi keamanan.
    await tx.session.deleteMany({ where: { userId, ...(keepSessionHash ? { NOT: { tokenHash: keepSessionHash } } : {}) } });
    await logActivity(tx, actor, {
      action: "PASSWORD_CHANGE",
      entityType: "USER",
      entityId: userId,
      description: "Mengganti kata sandi",
    });
  });
}
