// Utilitas tanggal. Dua jenis nilai:
// 1. Tanggal kalender ("YYYY-MM-DD") — disimpan sebagai @db.Date (JS Date pada 00:00 UTC).
// 2. Waktu kejadian (timestamp) — disimpan UTC, ditampilkan dalam zona waktu aplikasi.
// Periode tagihan memakai format "YYYY-MM".

export const DEFAULT_TZ = "Asia/Jakarta";

export const TIMEZONES = [
  { value: "Asia/Jakarta", label: "WIB (Asia/Jakarta)" },
  { value: "Asia/Makassar", label: "WITA (Asia/Makassar)" },
  { value: "Asia/Jayapura", label: "WIT (Asia/Jayapura)" },
] as const;

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const PERIOD = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isValidDateISO(value: string): boolean {
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1) return false;
  return d <= daysInMonth(y, mo);
}

export function isValidPeriod(value: string): boolean {
  return PERIOD.test(value);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** "YYYY-MM-DD" → Date pada 00:00 UTC (untuk kolom @db.Date). */
export function toDbDate(iso: string): Date {
  if (!isValidDateISO(iso)) throw new Error(`Tanggal tidak valid: ${iso}`);
  return new Date(`${iso}T00:00:00.000Z`);
}

/** Date dari kolom @db.Date → "YYYY-MM-DD". */
export function fromDbDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Bagian tanggal/jam sebuah instant pada zona waktu tertentu. */
function zonedParts(instant: Date, tz: string) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(fmt.formatToParts(instant).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

function pad(n: number, len = 2) {
  return String(n).padStart(len, "0");
}

/** Tanggal hari ini ("YYYY-MM-DD") menurut zona waktu aplikasi. */
export function todayISO(tz: string = DEFAULT_TZ, now: Date = new Date()): string {
  const p = zonedParts(now, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Tanggal ("YYYY-MM-DD") dari sebuah instant menurut zona waktu. */
export function instantToDateISO(instant: Date, tz: string = DEFAULT_TZ): string {
  return todayISO(tz, instant);
}

/** Jam ("HH:MM") dari sebuah instant menurut zona waktu. */
export function instantToTime(instant: Date, tz: string = DEFAULT_TZ): string {
  const p = zonedParts(instant, tz);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Selisih zona waktu (menit) terhadap UTC pada instant tertentu. */
function offsetMinutes(instant: Date, tz: string): number {
  const p = zonedParts(instant, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - instant.getTime()) / 60000);
}

/** Tanggal + jam lokal di zona waktu → instant UTC. */
export function zonedToUtc(dateISO: string, time: string = "00:00", tz: string = DEFAULT_TZ): Date {
  if (!isValidDateISO(dateISO)) throw new Error(`Tanggal tidak valid: ${dateISO}`);
  const [y, m, d] = dateISO.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh || 0, mm || 0);
  let result = guess - offsetMinutes(new Date(guess), tz) * 60000;
  // Koreksi sekali lagi untuk zona dengan perubahan offset.
  result = guess - offsetMinutes(new Date(result), tz) * 60000;
  return new Date(result);
}

export function addDaysISO(iso: string, days: number): string {
  const d = toDbDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return fromDbDate(d);
}

/** Rentang instant [gte, lt) untuk tanggal from..to (inklusif) di zona waktu. */
export function dateRangeToUtc(fromISO: string, toISO: string, tz: string = DEFAULT_TZ) {
  return { gte: zonedToUtc(fromISO, "00:00", tz), lt: zonedToUtc(addDaysISO(toISO, 1), "00:00", tz) };
}

export function periodOf(iso: string): string {
  return iso.slice(0, 7);
}

export function currentPeriod(tz: string = DEFAULT_TZ, now: Date = new Date()): string {
  return periodOf(todayISO(tz, now));
}

export function addMonths(period: string, n: number): string {
  const [y, m] = period.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

export function periodStartISO(period: string): string {
  return `${period}-01`;
}

export function periodEndISO(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return `${period}-${pad(daysInMonth(y, m))}`;
}

/** Tanggal jatuh tempo untuk sebuah periode (hari dibatasi ke akhir bulan). */
export function dueDateForPeriod(period: string, dueDay: number): string {
  const [y, m] = period.split("-").map(Number);
  return `${period}-${pad(Math.min(Math.max(1, dueDay), daysInMonth(y, m)))}`;
}

export function monthName(month: number): string {
  return MONTHS[month - 1] ?? "";
}

/** "2026-12" → "Desember 2026" */
export function formatPeriod(period: string): string {
  if (!isValidPeriod(period)) return period;
  const [y, m] = period.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** "2026-12" → "Des 26" (untuk sumbu grafik). */
export function shortPeriod(period: string): string {
  if (!isValidPeriod(period)) return period;
  const [y, m] = period.split("-").map(Number);
  return `${MONTHS[m - 1].slice(0, 3)} ${String(y).slice(2)}`;
}

/** Tanggal kalender → "7 Desember 2026". Menerima "YYYY-MM-DD" atau Date dari @db.Date. */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "-";
  const iso = typeof value === "string" ? value : fromDbDate(value);
  if (!isValidDateISO(iso)) return "-";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Instant → "7 Desember 2026, 14.30" di zona waktu aplikasi. */
export function formatDateTime(value: Date | null | undefined, tz: string = DEFAULT_TZ): string {
  if (!value) return "-";
  const p = zonedParts(value, tz);
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}, ${pad(p.hour)}.${pad(p.minute)}`;
}

/** Selisih hari antara dua tanggal kalender (b - a). */
export function diffDays(aISO: string, bISO: string): number {
  return Math.round((toDbDate(bISO).getTime() - toDbDate(aISO).getTime()) / 86400000);
}

/** Daftar periode (YYYY-MM) dari `from` sampai `to` inklusif. */
export function periodsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let p = from;
  while (p <= to && out.length < 600) {
    out.push(p);
    p = addMonths(p, 1);
  }
  return out;
}
