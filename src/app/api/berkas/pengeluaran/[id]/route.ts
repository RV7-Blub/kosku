import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { readUpload } from "@/lib/uploads";
import { parseId } from "@/lib/params";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: RouteContext<"/api/berkas/pengeluaran/[id]">) {
  if (!(await getCurrentUser())) return Response.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const id = parseId((await ctx.params).id);
  const e = id ? await prisma.expense.findUnique({ where: { id }, select: { attachmentPath: true, attachmentMime: true, attachmentName: true } }) : null;
  if (!e?.attachmentPath) return Response.json({ error: "Lampiran tidak ditemukan." }, { status: 404 });
  try {
    const buf = await readUpload(e.attachmentPath);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": e.attachmentMime ?? "application/octet-stream",
        "Content-Disposition": `inline; filename="${(e.attachmentName ?? "lampiran").replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return Response.json({ error: "Berkas lampiran hilang dari server." }, { status: 404 });
  }
}
