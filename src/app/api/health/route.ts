import { prisma } from "@/lib/db";

export const runtime = "nodejs";

// Dipakai health check Docker. Tidak membocorkan informasi sensitif.
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ status: "db_error" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
