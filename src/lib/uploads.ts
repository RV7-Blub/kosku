import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { AppError } from "./errors";

export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

export function uploadDir() {
  // turbopackIgnore: folder ini hanya ada saat runtime, jangan ikut dilacak saat build.
  return path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR || "./data/uploads");
}

// Tipe file dikenali dari isi file (magic bytes), bukan dari nama/ekstensi.
function sniff(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return { mime: "image/png", ext: "png" };
  if (buf.length >= 12 && buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP")
    return { mime: "image/webp", ext: "webp" };
  if (buf.length >= 5 && buf.subarray(0, 5).toString() === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  return null;
}

/** Simpan berkas unggahan (foto struk / logo) dengan nama acak di luar folder publik. */
export async function saveUpload(file: File, kind: "logo" | "struk", allowPdf = true) {
  if (file.size === 0) throw new AppError("Berkas kosong.");
  if (file.size > MAX_UPLOAD_BYTES) throw new AppError("Ukuran berkas maksimal 3 MB. Perkecil foto terlebih dahulu.");
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type || (!allowPdf && type.mime === "application/pdf")) {
    throw new AppError(allowPdf ? "Format berkas harus JPG, PNG, WEBP, atau PDF." : "Format gambar harus JPG, PNG, atau WEBP.");
  }
  const dir = path.join(/* turbopackIgnore: true */ uploadDir(), kind);
  await fs.mkdir(/* turbopackIgnore: true */ dir, { recursive: true });
  const name = `${Date.now()}-${randomBytes(8).toString("hex")}.${type.ext}`;
  await fs.writeFile(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ dir, name), buf);
  return {
    path: `${kind}/${name}`,
    name: (file.name || name).replace(/[^\w.\- ()]/g, "_").slice(0, 150),
    mime: type.mime,
  };
}

/** Baca berkas unggahan dengan aman (menolak path traversal). */
export async function readUpload(relPath: string) {
  const base = uploadDir();
  const full = path.resolve(/* turbopackIgnore: true */ base, relPath);
  if (!full.startsWith(base + path.sep)) throw new AppError("Berkas tidak valid.");
  return fs.readFile(/* turbopackIgnore: true */ full);
}

export const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};
