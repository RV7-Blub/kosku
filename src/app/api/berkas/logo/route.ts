import { prisma } from "@/lib/db";
import { readUpload, MIME_BY_EXT } from "@/lib/uploads";

export const runtime = "nodejs";

// Logo boleh tampil di halaman masuk (tidak berisi data pribadi).
export async function GET() {
  const s = await prisma.appSettings.findUnique({ where: { id: 1 }, select: { logoPath: true } });
  if (!s?.logoPath) return new Response("Tidak ada logo", { status: 404 });
  try {
    const buf = await readUpload(s.logoPath);
    const ext = s.logoPath.split(".").pop() ?? "";
    return new Response(new Uint8Array(buf), {
      headers: { "Content-Type": MIME_BY_EXT[ext] ?? "application/octet-stream", "Cache-Control": "public, max-age=86400" },
    });
  } catch {
    return new Response("Logo tidak ditemukan", { status: 404 });
  }
}
