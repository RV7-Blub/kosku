import { ZodError } from "zod";
import { Prisma } from "@/generated/prisma/client";

/** Kesalahan yang pesannya aman & ramah untuk ditampilkan ke pengguna. */
export class AppError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AppError";
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/** Ubah error apa pun menjadi pesan bahasa Indonesia. Error tak terduga dicatat ke log server. */
export function toActionError(err: unknown): { ok: false; error: string; fieldErrors?: Record<string, string> } {
  if (err instanceof AppError) return { ok: false, error: err.message };
  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of err.issues) {
      const key = issue.path.join(".");
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Ada isian yang belum benar. Silakan periksa kembali.", fieldErrors };
  }
  if (isUniqueViolation(err)) {
    return { ok: false, error: "Data yang sama sudah ada. Silakan periksa kembali." };
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003") {
    return { ok: false, error: "Data ini masih terhubung dengan data lain, jadi tidak bisa diproses." };
  }
  console.error("[belanti-putri] Kesalahan tak terduga:", err);
  return { ok: false, error: "Terjadi kesalahan pada sistem. Silakan coba lagi beberapa saat lagi." };
}
