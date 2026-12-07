"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, FileStack, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/app/ui-bits";
import { formatPeriod } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import type { GenerateResult } from "@/lib/services/invoices";
import { generateInvoicesAction } from "@/app/actions/invoices";

export function GenerateForm({
  periods,
  defaultPeriod,
  counts,
  activeTenants,
}: {
  periods: string[];
  defaultPeriod: string;
  counts: Record<string, number>;
  activeTenants: number;
}) {
  const router = useRouter();
  const [period, setPeriod] = useState(defaultPeriod);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<GenerateResult | null>(null);

  const run = () =>
    start(async () => {
      const res = await generateInvoicesAction(period);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setResult(res.data);
      toast.success(
        res.data.created.length > 0
          ? `${res.data.created.length} tagihan ${formatPeriod(period)} berhasil dibuat.`
          : `Tidak ada tagihan baru. Semua penghuni sudah punya tagihan ${formatPeriod(period)}.`,
      );
      router.refresh();
    });

  if (result) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-3 rounded-xl bg-success-soft p-4 ring-1 ring-success/20">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" aria-hidden />
          <div>
            <p className="text-lg font-semibold">Selesai — {formatPeriod(result.period)}</p>
            <p>
              {result.created.length} tagihan baru dibuat, {result.skipped.length} dilewati.
            </p>
          </div>
        </div>
        {result.created.length > 0 && (
          <div>
            <p className="mb-2 font-semibold">Tagihan baru:</p>
            <ul className="divide-y rounded-xl ring-1 ring-foreground/10">
              {result.created.map((c) => (
                <li key={c.id} className="flex justify-between gap-3 px-4 py-2.5">
                  <Link href={`/tagihan/${c.id}`} className="text-primary hover:underline">
                    {c.tenantName} · Kamar {c.roomNumber}
                  </Link>
                  <span className="font-semibold">{formatRupiah(c.total)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {result.skipped.length > 0 && (
          <div>
            <p className="mb-2 font-semibold">Dilewati (sudah punya tagihan):</p>
            <ul className="divide-y rounded-xl text-muted-foreground ring-1 ring-foreground/10">
              {result.skipped.map((s, i) => (
                <li key={i} className="flex justify-between gap-3 px-4 py-2.5">
                  <span>{s.tenantName}</span>
                  <span className="text-sm">{s.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button variant="outline" size="lg" onClick={() => setResult(null)}>
            Buat untuk bulan lain
          </Button>
          <Button asChild size="lg">
            <Link href={`/tagihan?periode=${result.period}`}>Lihat tagihan {formatPeriod(result.period)}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="period">Untuk bulan</Label>
        <NativeSelect id="period" value={period} onChange={(e) => setPeriod(e.target.value)} className="sm:w-72">
          {periods.map((p) => (
            <option key={p} value={p}>
              {formatPeriod(p)}
              {counts[p] ? ` — sudah ada ${counts[p]} tagihan` : ""}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex items-start gap-3 rounded-xl bg-muted p-4 text-base">
        <Info className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <ul className="list-disc space-y-1 pl-4">
          <li>Tagihan dibuat untuk {activeTenants} penghuni aktif yang sudah masuk sebelum akhir bulan tersebut.</li>
          <li>Penghuni yang sudah punya tagihan bulan ini otomatis dilewati — aman ditekan berulang kali.</li>
          <li>Penghuni yang sudah keluar tidak ditagih.</li>
          <li>Harga memakai harga sewa yang berlaku untuk bulan tersebut.</li>
        </ul>
      </div>
      <div className="flex justify-end">
        <Button size="lg" onClick={run} disabled={pending}>
          <FileStack aria-hidden />
          {pending ? "Sedang membuat tagihan..." : `Buat tagihan ${formatPeriod(period)}`}
        </Button>
      </div>
    </div>
  );
}
