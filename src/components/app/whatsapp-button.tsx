import { MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { buildReminderMessage, whatsappLink, type ReminderInput } from "@/lib/whatsapp";

/**
 * Membuka WhatsApp dengan pesan pengingat yang sudah terisi.
 * Pesan TIDAK terkirim otomatis — pemilik tetap menekan tombol Kirim di WhatsApp.
 */
export function WhatsAppButton({
  phone,
  reminder,
  size = "default",
  className,
}: {
  phone: string;
  reminder: ReminderInput;
  size?: "default" | "sm";
  className?: string;
}) {
  const link = whatsappLink(phone, buildReminderMessage(reminder));
  if (!link) {
    return <span className="text-sm text-muted-foreground">Nomor WA tidak valid</span>;
  }
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      title="Buka WhatsApp dengan pesan pengingat (belum terkirim sampai Anda menekan Kirim)"
      className={cn(
        "no-print inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#1f8f4e] font-semibold whitespace-nowrap text-white outline-none hover:bg-[#1a7a43] focus-visible:ring-3 focus-visible:ring-[#1f8f4e]/40",
        size === "sm" ? "h-9 px-3 text-sm" : "h-11 px-4 text-base",
        className,
      )}
    >
      <MessageCircle className={size === "sm" ? "size-4" : "size-5"} aria-hidden />
      {reminder.overdue ? "Ingatkan via WA" : "Kirim pengingat WA"}
    </a>
  );
}
