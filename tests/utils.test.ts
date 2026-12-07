import { describe, expect, it } from "vitest";
import { formatRupiah, parseRupiahInput, terbilang } from "@/lib/money";
import {
  addMonths,
  dateRangeToUtc,
  dueDateForPeriod,
  formatDate,
  formatPeriod,
  isValidDateISO,
  todayISO,
  zonedToUtc,
} from "@/lib/dates";
import { buildReminderMessage, normalizePhone, whatsappLink } from "@/lib/whatsapp";
import { computeInvoiceStatus } from "@/lib/services/invoices";
import { checkLoginAllowed, recordLoginFailure } from "@/lib/rate-limit";

describe("uang", () => {
  it("format Rupiah", () => {
    expect(formatRupiah(1_500_000)).toBe("Rp1.500.000");
    expect(formatRupiah(-25_000)).toBe("-Rp25.000");
    expect(formatRupiah(0)).toBe("Rp0");
  });
  it("membaca input", () => {
    expect(parseRupiahInput("Rp 1.500.000")).toBe(1_500_000);
    expect(parseRupiahInput("")).toBeNull();
  });
  it("terbilang", () => {
    expect(terbilang(1_500_000)).toBe("Satu juta lima ratus ribu rupiah");
    expect(terbilang(1_250_750)).toBe("Satu juta dua ratus lima puluh ribu tujuh ratus lima puluh rupiah");
    expect(terbilang(11_000)).toBe("Sebelas ribu rupiah");
    expect(terbilang(100_000)).toBe("Seratus ribu rupiah");
  });
});

describe("tanggal", () => {
  it("format Indonesia DD MMMM YYYY", () => {
    expect(formatDate("2026-12-07")).toBe("7 Desember 2026");
    expect(formatPeriod("2026-02")).toBe("Februari 2026");
  });
  it("validasi & jatuh tempo di akhir bulan", () => {
    expect(isValidDateISO("2026-02-29")).toBe(false);
    expect(isValidDateISO("2028-02-29")).toBe(true);
    expect(dueDateForPeriod("2026-02", 28)).toBe("2026-02-28");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });
  it("zona waktu Asia/Jakarta (UTC+7)", () => {
    expect(zonedToUtc("2026-12-01", "00:00", "Asia/Jakarta").toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(todayISO("Asia/Jakarta", new Date("2026-11-30T17:30:00Z"))).toBe("2026-12-01");
    const r = dateRangeToUtc("2026-12-01", "2026-12-31", "Asia/Jakarta");
    expect(r.lt.toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });
});

describe("WhatsApp", () => {
  it("normalisasi nomor Indonesia", () => {
    expect(normalizePhone("0812-3456-7890")).toBe("6281234567890");
    expect(normalizePhone("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalizePhone("6281234567890")).toBe("6281234567890");
    expect(normalizePhone("81234567890")).toBe("6281234567890");
    expect(normalizePhone("021-123456")).toBeNull();
    expect(normalizePhone("abc")).toBeNull();
  });
  it("link berisi pesan terisi otomatis", () => {
    const msg = buildReminderMessage({
      tenantName: "Siti",
      roomNumber: "101",
      period: "2026-12",
      amount: 1_500_000,
      dueDate: "2026-12-10",
      kosName: "Belanti Putri",
      overdue: false,
    });
    expect(msg).toContain("Halo Siti");
    expect(msg).toContain("Rp1.500.000");
    expect(msg).toContain("10 Desember 2026");
    expect(whatsappLink("0812 3456 7890", msg)).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=Halo%20Siti/);
  });
});

describe("status tagihan & batas login", () => {
  it("status dari jumlah terbayar", () => {
    expect(computeInvoiceStatus(1000, 0)).toBe("BELUM_DIBAYAR");
    expect(computeInvoiceStatus(1000, 1)).toBe("SEBAGIAN");
    expect(computeInvoiceStatus(1000, 999)).toBe("SEBAGIAN");
    expect(computeInvoiceStatus(1000, 1000)).toBe("LUNAS");
    expect(computeInvoiceStatus(0, 0)).toBe("LUNAS");
  });
  it("login dikunci setelah 5 kali gagal", () => {
    const k = "ip-test";
    for (let i = 0; i < 5; i++) recordLoginFailure(k, 1000);
    expect(checkLoginAllowed(k, 2000).allowed).toBe(false);
    expect(checkLoginAllowed(k, 1000 + 16 * 60000).allowed).toBe(true);
  });
});
