import { formatDateTime, formatPeriod } from "@/lib/dates";
import { formatRupiah, terbilang } from "@/lib/money";
import { PAYMENT_METHOD_LABEL, receiptPurpose } from "@/lib/labels";
import { formatPhone } from "@/lib/whatsapp";
import type { ReceiptData } from "@/lib/services/payments";

type Settings = { kosName: string; address: string; phone: string; ownerName: string; receiptFooter: string; logoPath: string | null };

/** Kwitansi A4 (HTML) — dipakai untuk pratinjau & cetak. Data diambil dari snapshot transaksi. */
export function ReceiptDocument({ data, settings, tz, logoUrl }: { data: ReceiptData; settings: Settings; tz: string; logoUrl?: string | null }) {
  const full = data.statusAfter === "LUNAS";
  const reversed = !!data.reversedBy;
  const rows: [string, string][] = [
    ["No. Kwitansi", data.receiptNumber ?? "-"],
    ["No. Transaksi", data.transactionNumber],
    ["Tanggal bayar", formatDateTime(data.paidAt, tz)],
    ["Diterima dari", data.tenant.fullName],
    ["Kamar", data.invoice.room.number],
    [
      "Untuk pembayaran",
      receiptPurpose({ isDownPayment: data.isDownPayment, periodLabel: formatPeriod(data.invoice.period), invoiceNumber: data.invoice.number }),
    ],
    ["Cara pembayaran", PAYMENT_METHOD_LABEL[data.method]],
  ];
  return (
    <article className="relative mx-auto w-full max-w-[210mm] overflow-hidden bg-white p-6 text-[15px] leading-relaxed text-neutral-900 sm:p-10 print:p-0">
      {reversed && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
          <span className="-rotate-12 rounded-2xl border-8 border-red-600/40 px-10 py-4 text-6xl font-black tracking-widest text-red-600/40">
            DIBATALKAN
          </span>
        </div>
      )}
      <header className="flex items-start justify-between gap-6 border-b-2 border-neutral-800 pb-4">
        <div className="flex items-start gap-4">
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="size-16 rounded-lg object-cover" />
          )}
          <div>
            <h1 className="text-2xl font-bold">{settings.kosName}</h1>
            {settings.address && <p className="text-sm whitespace-pre-line">{settings.address}</p>}
            {settings.phone && <p className="text-sm">Telp/WA: {settings.phone}</p>}
          </div>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold tracking-wide">KWITANSI</p>
          <p className="text-sm">{data.isDownPayment ? "Bukti Pembayaran DP / Uang Muka" : "Bukti Pembayaran Sewa Kos"}</p>
        </div>
      </header>

      <section className="mt-5 grid grid-cols-[11rem_1fr] gap-x-3 gap-y-1.5 max-sm:grid-cols-[8.5rem_1fr]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <span className="text-neutral-600">{k}</span>
            <span className="font-medium">: {v}</span>
          </div>
        ))}
      </section>

      <section className="mt-5 rounded-lg border-2 border-neutral-800 p-4">
        <p className="text-sm text-neutral-600">Jumlah uang diterima pada transaksi ini</p>
        <p className="text-3xl font-bold">{formatRupiah(data.amount)}</p>
        <p className="mt-1 text-sm italic">Terbilang: {terbilang(data.amount)}</p>
      </section>

      <section className="mt-5">
        <table className="w-full border-collapse text-[15px]">
          <tbody>
            <tr className="border-b">
              <td className="py-1.5">Total tagihan</td>
              <td className="py-1.5 text-right">{formatRupiah(data.invoiceTotal)}</td>
            </tr>
            <tr className="border-b">
              <td className="py-1.5">Sudah dibayar sebelumnya</td>
              <td className="py-1.5 text-right">{formatRupiah(data.paidBefore)}</td>
            </tr>
            <tr className="border-b">
              <td className="py-1.5">Dibayar pada transaksi ini</td>
              <td className="py-1.5 text-right">{formatRupiah(data.amount)}</td>
            </tr>
            <tr>
              <td className="py-1.5 font-bold">Sisa tagihan</td>
              <td className="py-1.5 text-right font-bold">{formatRupiah(data.balanceAfter)}</td>
            </tr>
          </tbody>
        </table>
        <div
          className={
            full
              ? "mt-4 rounded-lg border-2 border-green-700 bg-green-50 p-3 text-center text-lg font-bold text-green-800"
              : "mt-4 rounded-lg border-2 border-amber-600 bg-amber-50 p-3 text-center text-lg font-bold text-amber-800"
          }
        >
          {full ? "STATUS: LUNAS" : `STATUS: PEMBAYARAN SEBAGIAN — sisa ${formatRupiah(data.balanceAfter)} belum dibayar`}
        </div>
      </section>

      {(data.notes || reversed) && (
        <section className="mt-4 text-sm">
          {data.notes && <p>Catatan: {data.notes}</p>}
          {reversed && (
            <p className="font-semibold text-red-700">
              Transaksi ini telah DIBATALKAN pada {formatDateTime(data.reversedBy!.paidAt, tz)} ({data.reversedBy!.transactionNumber}).
              Alasan: {data.reversedBy!.notes}
            </p>
          )}
        </section>
      )}

      <section className="mt-10 grid grid-cols-2 gap-6 text-center">
        <div>
          <p>Penyetor,</p>
          <div className="h-20" />
          <p className="font-semibold">( {data.tenant.fullName} )</p>
          <p className="text-xs text-neutral-500">{formatPhone(data.tenant.phone)}</p>
        </div>
        <div>
          <p>Penerima,</p>
          <div className="h-20" />
          <p className="font-semibold">( {settings.ownerName || data.recordedBy.name} )</p>
          <p className="text-xs text-neutral-500">{settings.kosName}</p>
        </div>
      </section>

      <footer className="mt-8 border-t pt-3 text-center text-xs text-neutral-500">
        {settings.receiptFooter && <p className="mb-1 whitespace-pre-line">{settings.receiptFooter}</p>}
        <p>Dicatat oleh {data.recordedBy.name}. Kwitansi ini dibuat oleh sistem dan dapat dicetak ulang tanpa mengubah transaksi.</p>
      </footer>
    </article>
  );
}
