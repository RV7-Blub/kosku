import { formatRupiah } from "./money";
import { formatDate, formatPeriod } from "./dates";

/**
 * Normalisasi nomor HP Indonesia ke format internasional tanpa "+", mis. "6281234567890".
 * Menerima: 0812..., 812..., +62 812..., 62812..., dengan spasi/titik/strip.
 * Mengembalikan null bila tidak valid.
 */
export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let digits = input.trim().replace(/[\s.\-()]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith("8")) digits = `62${digits}`;
  if (!digits.startsWith("62")) return null;
  const national = digits.slice(2);
  // Nomor seluler Indonesia: diawali 8, total 9–13 digit setelah kode negara.
  if (!/^8\d{8,12}$/.test(national)) return null;
  return digits;
}

/** Tampilan rapi: 6281234567890 → "0812-3456-7890" */
export function formatPhone(input: string | null | undefined): string {
  const n = normalizePhone(input);
  if (!n) return input ?? "-";
  const local = `0${n.slice(2)}`;
  return local.replace(/^(\d{4})(\d{4})(\d+)$/, "$1-$2-$3");
}

export type ReminderInput = {
  tenantName: string;
  roomNumber: string;
  period: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  kosName: string;
  overdue: boolean;
};

export function buildReminderMessage(r: ReminderInput): string {
  const periode = formatPeriod(r.period);
  const nominal = formatRupiah(r.amount);
  const tanggal = formatDate(r.dueDate);
  if (r.overdue) {
    return (
      `Halo ${r.tenantName}, semoga sehat selalu. ` +
      `Kami ingin mengingatkan dengan hormat bahwa pembayaran kos kamar ${r.roomNumber} ` +
      `untuk periode ${periode} sebesar ${nominal} sudah melewati jatuh tempo pada ${tanggal}. ` +
      `Mohon kesediaannya untuk melakukan pembayaran. Bila sudah membayar, mohon abaikan pesan ini. ` +
      `Terima kasih. — ${r.kosName}`
    );
  }
  return (
    `Halo ${r.tenantName}, kami ingin mengingatkan bahwa pembayaran kos kamar ${r.roomNumber} ` +
    `untuk periode ${periode} sebesar ${nominal} akan jatuh tempo pada ${tanggal}. ` +
    `Terima kasih. — ${r.kosName}`
  );
}

/** Link click-to-chat. Pesan tidak terkirim otomatis — pemilik tetap menekan Kirim di WhatsApp. */
export function whatsappLink(phone: string, message: string): string | null {
  const n = normalizePhone(phone);
  if (!n) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(message)}`;
}
