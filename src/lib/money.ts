// Semua nilai uang adalah bilangan bulat Rupiah. Tidak ada float.

export const MAX_MONEY = 1_000_000_000;

const nf = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

/** 1500000 → "Rp1.500.000" ; -25000 → "-Rp25.000" */
export function formatRupiah(value: number | null | undefined): string {
  const n = value ?? 0;
  if (!Number.isSafeInteger(n)) throw new Error("Nilai uang harus bilangan bulat");
  return `${n < 0 ? "-" : ""}Rp${nf.format(Math.abs(n))}`;
}

/** Format angka saja: 1500000 → "1.500.000" */
export function formatNumber(value: number): string {
  return nf.format(value);
}

/** Ambil angka dari input pengguna ("Rp 1.500.000" → 1500000). Kosong → null. */
export function parseRupiahInput(text: string): number | null {
  const digits = text.replace(/\D/g, "");
  if (!digits) return null;
  const n = Number(digits.slice(0, 13));
  return Number.isSafeInteger(n) ? n : null;
}

export function assertMoney(n: number, label = "Nominal") {
  if (!Number.isSafeInteger(n)) throw new Error(`${label} harus bilangan bulat`);
}

const SATUAN = [
  "", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas",
];

function terbilangRaw(n: number): string {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${SATUAN[n - 10]} belas`;
  if (n < 100) return `${SATUAN[Math.floor(n / 10)]} puluh ${terbilangRaw(n % 10)}`;
  if (n < 200) return `seratus ${terbilangRaw(n - 100)}`;
  if (n < 1000) return `${SATUAN[Math.floor(n / 100)]} ratus ${terbilangRaw(n % 100)}`;
  if (n < 2000) return `seribu ${terbilangRaw(n - 1000)}`;
  if (n < 1_000_000) return `${terbilangRaw(Math.floor(n / 1000))} ribu ${terbilangRaw(n % 1000)}`;
  if (n < 1_000_000_000) return `${terbilangRaw(Math.floor(n / 1_000_000))} juta ${terbilangRaw(n % 1_000_000)}`;
  if (n < 1_000_000_000_000)
    return `${terbilangRaw(Math.floor(n / 1_000_000_000))} miliar ${terbilangRaw(n % 1_000_000_000)}`;
  return `${terbilangRaw(Math.floor(n / 1_000_000_000_000))} triliun ${terbilangRaw(n % 1_000_000_000_000)}`;
}

/** 1500000 → "Satu juta lima ratus ribu rupiah" (untuk kwitansi). */
export function terbilang(n: number): string {
  if (!Number.isSafeInteger(n)) return "";
  if (n === 0) return "Nol rupiah";
  const words = `${n < 0 ? "minus " : ""}${terbilangRaw(Math.abs(n))}`.replace(/\s+/g, " ").trim();
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} rupiah`;
}
