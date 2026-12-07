import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { parseId } from "@/lib/params";
import { getReceipt } from "@/lib/services/payments";
import { Button } from "@/components/ui/button";
import { ReceiptDocument } from "@/components/app/receipt";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Kwitansi" };

export default async function ReceiptPrintPage(props: PageProps<"/kwitansi/[id]">) {
  const { settings, tz } = await getPageContext();
  const id = parseId((await props.params).id);
  const data = id ? await getReceipt(prisma, id) : null;
  if (!data) notFound();
  const logoUrl = settings.logoPath ? `/api/berkas/logo?v=${settings.updatedAt.getTime()}` : null;
  return (
    <div className="min-h-dvh bg-muted print:bg-white">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-3">
        <Button asChild variant="outline">
          <Link href={`/pembayaran/${data.id}`}>
            <ArrowLeft aria-hidden /> Kembali
          </Link>
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="lg">
            <a href={`/api/kwitansi/${data.id}/pdf`}>
              <Download aria-hidden /> Unduh PDF
            </a>
          </Button>
          <PrintButton />
        </div>
      </div>
      <div className="mx-auto my-6 max-w-[210mm] shadow-lg print:my-0 print:shadow-none">
        <ReceiptDocument data={data} settings={settings} tz={tz} logoUrl={logoUrl} />
      </div>
    </div>
  );
}
