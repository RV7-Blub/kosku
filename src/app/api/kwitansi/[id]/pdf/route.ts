import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/services/common";
import { getReceipt } from "@/lib/services/payments";
import { renderReceiptPdf } from "@/lib/pdf/receipt-pdf";
import { readUpload } from "@/lib/uploads";
import { parseId } from "@/lib/params";

export const runtime = "nodejs";

// Hanya membaca data: mengunduh/cetak ulang kwitansi tidak pernah membuat transaksi baru.
export async function GET(_req: Request, ctx: RouteContext<"/api/kwitansi/[id]/pdf">) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const id = parseId((await ctx.params).id);
  const data = id ? await getReceipt(prisma, id) : null;
  if (!data) return Response.json({ error: "Kwitansi tidak ditemukan." }, { status: 404 });
  const settings = await getSettings(prisma);
  let logo: Buffer | null = null;
  if (settings.logoPath && !settings.logoPath.endsWith(".webp")) {
    logo = await readUpload(settings.logoPath).catch(() => null);
  }
  const pdf = await renderReceiptPdf(data, settings, settings.timezone, logo);
  const filename = `Kwitansi-${(data.receiptNumber ?? data.transactionNumber).replaceAll("/", "-")}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
