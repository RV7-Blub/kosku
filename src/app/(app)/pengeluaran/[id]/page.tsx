import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Paperclip, Pencil, Trash2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { parseId } from "@/lib/params";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { ACTION_LABEL, EXPENSE_CATEGORY_LABEL, PAYMENT_METHOD_LABEL } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { InfoList, PageHeader, Section, StatusPill } from "@/components/app/ui-bits";
import { ConfirmAction } from "@/components/app/confirm-action";
import { deleteExpenseAction } from "@/app/actions/expenses";

export const metadata: Metadata = { title: "Detail Pengeluaran" };

export default async function ExpenseDetailPage(props: PageProps<"/pengeluaran/[id]">) {
  const { tz } = await getPageContext();
  const id = parseId((await props.params).id);
  const e = id
    ? await prisma.expense.findUnique({
        where: { id },
        include: { createdBy: { select: { name: true } }, deletedBy: { select: { name: true } } },
      })
    : null;
  if (!e) notFound();
  const history = await prisma.activityLog.findMany({
    where: { entityType: "EXPENSE", entityId: String(e.id) },
    orderBy: { createdAt: "asc" },
  });
  const del = deleteExpenseAction.bind(null, e.id);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader
        title={e.description}
        description={`${e.number} · ${formatDate(e.date)}`}
        back={{ href: "/pengeluaran", label: "Kembali ke pengeluaran" }}
        actions={
          !e.isDeleted && (
            <>
              <Button asChild size="lg" variant="outline">
                <Link href={`/pengeluaran/${e.id}/ubah`}>
                  <Pencil aria-hidden /> Koreksi
                </Link>
              </Button>
              <ConfirmAction
                trigger={
                  <>
                    <Trash2 aria-hidden /> Hapus
                  </>
                }
                title="Hapus pengeluaran ini?"
                description="Pengeluaran tidak lagi dihitung di laporan, tetapi datanya tetap tersimpan untuk jejak audit."
                confirmLabel="Ya, hapus"
                danger
                reasonLabel="Alasan penghapusan"
                action={del}
                successMessage="Pengeluaran dihapus."
              />
            </>
          )
        }
      />

      {e.isDeleted && (
        <div className="rounded-xl bg-danger-soft p-4 text-base ring-1 ring-destructive/20">
          <p className="font-semibold text-destructive">Pengeluaran ini sudah dihapus dan tidak dihitung di laporan.</p>
          <p>
            {e.deletedAt ? formatDateTime(e.deletedAt, tz) : ""} oleh {e.deletedBy?.name ?? "-"}. Alasan: {e.deleteReason}
          </p>
        </div>
      )}

      <Section title="Rincian">
        <InfoList
          items={[
            { label: "Jumlah", value: <span className="text-xl font-bold">{formatRupiah(e.amount)}</span> },
            { label: "Kategori", value: EXPENSE_CATEGORY_LABEL[e.category] },
            { label: "Tanggal", value: formatDate(e.date) },
            { label: "Cara bayar", value: PAYMENT_METHOD_LABEL[e.method] },
            { label: "Catatan", value: e.notes ?? "-" },
            {
              label: "Lampiran struk",
              value: e.attachmentPath ? (
                <a href={`/api/berkas/pengeluaran/${e.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-primary hover:underline">
                  <Paperclip className="size-4" aria-hidden /> {e.attachmentName ?? "Lihat lampiran"}
                </a>
              ) : (
                "-"
              ),
            },
            { label: "Dicatat oleh", value: `${e.createdBy?.name ?? "-"} (${formatDateTime(e.createdAt, tz)})` },
            { label: "Status", value: e.isDeleted ? <StatusPill tone="danger">Dihapus</StatusPill> : <StatusPill tone="success">Tercatat</StatusPill> },
          ]}
        />
      </Section>

      <Section title="Riwayat Perubahan" description="Setiap koreksi dan penghapusan tercatat dan tidak bisa diubah.">
        <ol className="flex flex-col divide-y">
          {history.map((h) => (
            <li key={h.id} className="py-3">
              <p className="font-semibold">
                {ACTION_LABEL[h.action] ?? h.action} · {formatDateTime(h.createdAt, tz)} · {h.userName ?? "-"}
              </p>
              <p className="text-base text-muted-foreground">{h.description}</p>
              {h.details && typeof h.details === "object" && "alasan" in (h.details as object) && (
                <p className="text-base">Alasan: {String((h.details as Record<string, unknown>).alasan)}</p>
              )}
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
