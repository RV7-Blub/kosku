import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/services/common";
import { buildReport, resolveRange } from "@/lib/services/reports";
import { renderReportPdf } from "@/lib/pdf/report-pdf";
import { renderReportXlsx } from "@/lib/excel/report-xlsx";

export const runtime = "nodejs";

export async function GET(req: Request, ctx: RouteContext<"/api/laporan/[format]">) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const { format } = await ctx.params;
  if (format !== "pdf" && format !== "excel") return Response.json({ error: "Format tidak dikenal." }, { status: 404 });

  const sp = new URL(req.url).searchParams;
  const settings = await getSettings(prisma);
  const tz = settings.timezone;
  const range = resolveRange(
    {
      rentang: sp.get("rentang") ?? undefined,
      dari: sp.get("dari") ?? undefined,
      sampai: sp.get("sampai") ?? undefined,
      tahun: sp.get("tahun") ?? undefined,
    },
    tz,
  );
  const report = await buildReport(prisma, range, tz);
  const base = `Laporan-${settings.kosName.replace(/[^\w]+/g, "-")}-${range.from}-sd-${range.to}`;

  if (format === "pdf") {
    const buf = await renderReportPdf(report, settings.kosName, tz);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${base}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  }
  const buf = await renderReportXlsx(report, settings.kosName, tz);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${base}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
