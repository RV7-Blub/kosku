import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { pageArgs } from "@/lib/services/common";
import { dateRangeToUtc, formatDateTime, isValidDateISO } from "@/lib/dates";
import { ACTION_LABEL, ENTITY_LABEL } from "@/lib/labels";
import { int, str } from "@/lib/params";
import { Input } from "@/components/ui/input";
import { EmptyState, FilterBar, FilterField, NativeSelect, PageHeader, Pagination, StatusPill } from "@/components/app/ui-bits";

export const metadata: Metadata = { title: "Riwayat Aktivitas" };

const PER_PAGE = 30;

const ENTITY_LINK: Record<string, string> = {
  ROOM: "/kamar",
  TENANT: "/penghuni",
  INVOICE: "/tagihan",
  PAYMENT: "/pembayaran",
  EXPENSE: "/pengeluaran",
};

export default async function ActivityPage(props: PageProps<"/aktivitas">) {
  const { tz } = await getPageContext();
  const sp = await props.searchParams;
  const jenis = str(sp, "jenis");
  const entity = jenis && ENTITY_LABEL[jenis] ? jenis : undefined;
  const q = str(sp, "q");
  const dariRaw = str(sp, "dari");
  const sampaiRaw = str(sp, "sampai");
  const dari = dariRaw && isValidDateISO(dariRaw) ? dariRaw : undefined;
  const sampai = sampaiRaw && isValidDateISO(sampaiRaw) ? sampaiRaw : undefined;
  const { skip, take, page } = pageArgs(int(sp, "halaman"), PER_PAGE);
  const range = dari || sampai ? dateRangeToUtc(dari ?? "2000-01-01", sampai ?? "2100-12-31", tz) : null;

  const where: Prisma.ActivityLogWhereInput = {
    ...(entity ? { entityType: entity } : {}),
    ...(range ? { createdAt: { gte: range.gte, lt: range.lt } } : {}),
    ...(q ? { OR: [{ description: { contains: q, mode: "insensitive" } }, { userName: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const [logs, total] = await Promise.all([
    prisma.activityLog.findMany({ where, orderBy: { createdAt: "desc" }, skip, take }),
    prisma.activityLog.count({ where }),
  ]);

  return (
    <>
      <PageHeader
        title="Riwayat Aktivitas"
        description="Catatan semua kegiatan penting di aplikasi. Riwayat ini tidak bisa diubah atau dihapus."
      />
      <FilterBar resetHref="/aktivitas">
        <FilterField label="Cari" className="sm:flex-1">
          <Input name="q" defaultValue={q} placeholder="Contoh: pembayaran, nama penghuni" />
        </FilterField>
        <FilterField label="Jenis data">
          <NativeSelect name="jenis" defaultValue={entity ?? ""}>
            <option value="">Semua</option>
            {Object.entries(ENTITY_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </FilterField>
        <FilterField label="Dari tanggal">
          <Input type="date" name="dari" defaultValue={dari} />
        </FilterField>
        <FilterField label="Sampai tanggal">
          <Input type="date" name="sampai" defaultValue={sampai} />
        </FilterField>
      </FilterBar>

      {logs.length === 0 ? (
        <EmptyState title="Belum ada aktivitas" />
      ) : (
        <ol className="flex flex-col gap-3">
          {logs.map((log) => {
            const href = log.entityId && ENTITY_LINK[log.entityType] ? `${ENTITY_LINK[log.entityType]}/${log.entityId}` : null;
            const danger = ["LOGIN_FAILED", "PAYMENT_REVERSE", "INVOICE_CANCEL", "EXPENSE_DELETE", "ROOM_DELETE", "TENANT_DELETE"].includes(log.action);
            return (
              <li key={log.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone={danger ? "danger" : log.entityType === "PAYMENT" ? "success" : "rose"}>
                    {ACTION_LABEL[log.action] ?? log.action}
                  </StatusPill>
                  <span className="text-sm text-muted-foreground">
                    {formatDateTime(log.createdAt, tz)} · {log.userName ?? "Sistem"}
                    {log.ipAddress ? ` · ${log.ipAddress}` : ""}
                  </span>
                </div>
                <p className="mt-2 text-base">
                  {href ? (
                    <Link href={href} className="hover:underline">
                      {log.description}
                    </Link>
                  ) : (
                    log.description
                  )}
                </p>
                {log.details != null && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-primary">Lihat rincian</summary>
                    <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap">
                      {JSON.stringify(log.details, null, 2)}
                    </pre>
                  </details>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <Pagination page={page} total={total} pageSize={PER_PAGE} basePath="/aktivitas" params={{ q, jenis: entity, dari, sampai }} />
    </>
  );
}
