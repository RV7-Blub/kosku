import { spawn } from "node:child_process";
import { prisma } from "@/lib/db";
import { getActor } from "@/lib/auth";
import { logActivity, getSettings } from "@/lib/services/common";
import { instantToDateISO, instantToTime } from "@/lib/dates";

export const runtime = "nodejs";

/**
 * Unduh cadangan database (format pg_dump custom, bisa dipulihkan dengan pg_restore).
 * Hanya untuk pemilik. Kredensial database tidak pernah dikirim ke browser.
 */
export async function GET() {
  const actor = await getActor();
  if (!actor) return Response.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (actor.role !== "PEMILIK") return Response.json({ error: "Hanya pemilik yang boleh mengunduh cadangan." }, { status: 403 });

  const url = process.env.DATABASE_URL;
  if (!url) return Response.json({ error: "Database belum dikonfigurasi." }, { status: 500 });
  const pgDump = process.env.PG_DUMP_PATH || "pg_dump";

  // Uji dulu bahwa pg_dump tersedia.
  const ok = await new Promise<boolean>((resolve) => {
    const p = spawn(/* turbopackIgnore: true */ pgDump, ["--version"]);
    p.on("error", () => resolve(false));
    p.on("close", (code) => resolve(code === 0));
  });
  if (!ok) {
    return Response.json(
      { error: "Program pg_dump tidak tersedia di server ini. Gunakan skrip backup di server (lihat BACKUP_RESTORE.md)." },
      { status: 500 },
    );
  }

  const settings = await getSettings(prisma);
  const now = new Date();
  const stamp = `${instantToDateISO(now, settings.timezone)}_${instantToTime(now, settings.timezone).replace(":", "")}`;
  await logActivity(prisma, actor, { action: "BACKUP_EXPORT", entityType: "BACKUP", description: "Mengunduh cadangan database" });

  // Kata sandi diteruskan lewat variabel lingkungan, bukan argumen (tidak terlihat di daftar proses).
  const parsed = new URL(url);
  parsed.searchParams.delete("schema");
  const password = decodeURIComponent(parsed.password);
  parsed.password = "";
  const child = spawn(/* turbopackIgnore: true */ pgDump, ["--format=custom", "--no-owner", "--no-privileges", `--dbname=${parsed.toString()}`], {
    env: { ...process.env, PGPASSWORD: password },
  });
  child.stderr.on("data", (d) => console.error("[pg_dump]", String(d)));

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      child.stdout.on("data", (chunk: Buffer) => controller.enqueue(new Uint8Array(chunk)));
      child.on("close", (code) => {
        if (code === 0) controller.close();
        else controller.error(new Error(`pg_dump gagal (kode ${code})`));
      });
      child.on("error", (err) => controller.error(err));
    },
    cancel() {
      child.kill();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="belanti-putri_manual_${stamp}.dump"`,
      "Cache-Control": "private, no-store",
    },
  });
}
