// Skema validasi bersama (client + server). Pesan dalam bahasa Indonesia.
import { z } from "zod";
import { isValidDateISO, isValidPeriod } from "./dates";
import { MAX_MONEY } from "./money";
import { normalizePhone } from "./whatsapp";

const money = (label: string) =>
  z
    .number({ error: `${label} wajib diisi` })
    .int(`${label} harus angka bulat`)
    .min(0, `${label} tidak boleh negatif`)
    .max(MAX_MONEY, `${label} terlalu besar`);

const positiveMoney = (label: string) => money(label).min(1, `${label} harus lebih dari 0`);

const text = (max: number) => z.string().trim().max(max, `Maksimal ${max} karakter`);

const requiredText = (label: string, max: number) =>
  z.string({ error: `${label} wajib diisi` }).trim().min(1, `${label} wajib diisi`).max(max, `Maksimal ${max} karakter`);

const dateISO = (label = "Tanggal") =>
  z.string({ error: `${label} wajib diisi` }).refine(isValidDateISO, `${label} tidak valid`);

const period = z.string({ error: "Periode wajib diisi" }).refine(isValidPeriod, "Periode tidak valid");

const phone = z
  .string({ error: "Nomor HP wajib diisi" })
  .trim()
  .min(1, "Nomor HP wajib diisi")
  .refine((v) => normalizePhone(v) !== null, "Nomor HP tidak valid. Contoh: 0812 3456 7890");

const optionalPhone = z
  .string()
  .trim()
  .refine((v) => v === "" || normalizePhone(v) !== null, "Nomor HP tidak valid. Contoh: 0812 3456 7890");

const id = (label: string) => z.number({ error: `${label} wajib dipilih` }).int().positive(`${label} wajib dipilih`);

const dueDay = z
  .number({ error: "Tanggal jatuh tempo wajib diisi" })
  .int("Tanggal jatuh tempo harus angka bulat")
  .min(1, "Tanggal jatuh tempo antara 1 sampai 28")
  .max(28, "Tanggal jatuh tempo antara 1 sampai 28");

const paymentMethod = z.enum(["TUNAI", "TRANSFER", "LAINNYA"], { error: "Pilih cara pembayaran" });

const reason = z.string().trim().min(5, "Tuliskan alasan minimal 5 karakter").max(500, "Maksimal 500 karakter");

const idempotencyKey = z.string().min(16).max(64);

// ---------- Kamar ----------
export const roomSchema = z.object({
  number: requiredText("Nomor kamar", 20),
  name: text(100),
  monthlyRent: money("Harga sewa"),
  status: z.enum(["KOSONG", "TERISI", "PERBAIKAN", "TIDAK_TERSEDIA"], { error: "Pilih status kamar" }),
  description: text(1000),
  notes: text(1000),
});
export type RoomInput = z.infer<typeof roomSchema>;

const paidTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam tidak valid");

// ---------- Penghuni ----------
// DP / uang muka yang sudah diterima sebelum penghuni masuk. Dicatat sebagai pembayaran
// pada tagihan bulan pertama, dengan tanggal bayar = tanggal DP diterima.
export const downPaymentSchema = z.object({
  amount: positiveMoney("Jumlah DP"),
  method: paymentMethod,
  paidDate: dateISO("Tanggal DP diterima"),
  paidTime,
  notes: text(500),
  idempotencyKey,
});
export type DownPaymentInput = z.infer<typeof downPaymentSchema>;

export const tenantCreateSchema = z.object({
  fullName: requiredText("Nama lengkap", 120),
  phone,
  roomId: id("Kamar"),
  moveInDate: dateISO("Tanggal masuk"),
  monthlyRent: money("Harga sewa"),
  dueDay,
  deposit: money("Deposit").nullable(),
  emergencyContactName: text(120),
  emergencyContactPhone: optionalPhone,
  notes: text(1000),
  downPayment: downPaymentSchema.nullable().optional(),
});
export type TenantCreateInput = z.infer<typeof tenantCreateSchema>;

export const tenantUpdateSchema = tenantCreateSchema.omit({
  roomId: true,
  moveInDate: true,
  monthlyRent: true,
  downPayment: true,
});
export type TenantUpdateInput = z.infer<typeof tenantUpdateSchema>;

export const rentChangeSchema = z.object({
  amount: money("Harga sewa baru"),
  effectivePeriod: period,
  note: text(300),
});
export type RentChangeInput = z.infer<typeof rentChangeSchema>;

export const roomTransferSchema = z.object({
  roomId: id("Kamar baru"),
  date: dateISO("Tanggal pindah"),
  note: text(300),
});
export type RoomTransferInput = z.infer<typeof roomTransferSchema>;

export const moveOutSchema = z.object({
  moveOutDate: dateISO("Tanggal keluar"),
  note: text(500),
});
export type MoveOutInput = z.infer<typeof moveOutSchema>;

// ---------- Tagihan ----------
export const generateInvoicesSchema = z.object({ period });
export type GenerateInvoicesInput = z.infer<typeof generateInvoicesSchema>;

const invoiceCharges = {
  additionalCharges: money("Biaya tambahan"),
  additionalChargesNote: text(200),
  discount: money("Potongan"),
  discountNote: text(200),
  notes: text(500),
};

export const manualInvoiceSchema = z.object({
  tenantId: id("Penghuni"),
  period,
  rentAmount: money("Harga sewa"),
  dueDate: dateISO("Tanggal jatuh tempo"),
  ...invoiceCharges,
});
export type ManualInvoiceInput = z.infer<typeof manualInvoiceSchema>;

export const invoiceAdjustSchema = z.object(invoiceCharges);
export type InvoiceAdjustInput = z.infer<typeof invoiceAdjustSchema>;

export const cancelSchema = z.object({ reason });
export type CancelInput = z.infer<typeof cancelSchema>;

// ---------- Pembayaran ----------
export const paymentSchema = z.object({
  invoiceId: id("Tagihan"),
  amount: positiveMoney("Jumlah uang diterima"),
  method: paymentMethod,
  paidDate: dateISO("Tanggal bayar"),
  paidTime,
  notes: text(500),
  isDownPayment: z.boolean().optional(),
  idempotencyKey,
});
export type PaymentInput = z.infer<typeof paymentSchema>;

export const reversalSchema = z.object({
  paymentId: id("Pembayaran"),
  reason,
  idempotencyKey,
});
export type ReversalInput = z.infer<typeof reversalSchema>;

// ---------- Pengeluaran ----------
export const expenseSchema = z.object({
  date: dateISO("Tanggal pengeluaran"),
  category: z.enum(
    ["LISTRIK", "AIR", "INTERNET", "KEBERSIHAN", "PERBAIKAN", "PEMELIHARAAN", "PERLENGKAPAN", "LAINNYA"],
    { error: "Pilih kategori" },
  ),
  description: requiredText("Keterangan", 200),
  amount: positiveMoney("Jumlah"),
  method: paymentMethod,
  notes: text(1000),
});
export type ExpenseInput = z.infer<typeof expenseSchema>;

export const expenseUpdateSchema = expenseSchema.extend({
  correctionReason: z.string().trim().min(5, "Tuliskan alasan koreksi minimal 5 karakter").max(500),
});
export type ExpenseUpdateInput = z.infer<typeof expenseUpdateSchema>;

// ---------- Pengaturan ----------
export const settingsSchema = z.object({
  kosName: requiredText("Nama kos", 100),
  address: text(500),
  phone: text(30),
  ownerName: text(100),
  receiptFooter: text(500),
  defaultDueDay: dueDay,
  timezone: z.enum(["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"], { error: "Pilih zona waktu" }),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

// ---------- Akun ----------
const password = z
  .string()
  .min(10, "Kata sandi minimal 10 karakter")
  .max(200, "Kata sandi terlalu panjang")
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Kata sandi harus berisi huruf dan angka");

const username = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Nama pengguna minimal 3 karakter")
  .max(50, "Nama pengguna maksimal 50 karakter")
  .regex(/^[a-z0-9._]+$/, "Nama pengguna hanya boleh huruf kecil, angka, titik, dan garis bawah");

export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, "Nama pengguna wajib diisi").max(50),
  password: z.string().min(1, "Kata sandi wajib diisi").max(200),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const setupSchema = z
  .object({
    setupToken: z.string().min(1, "Kode penyiapan wajib diisi").max(200),
    name: requiredText("Nama", 100),
    username,
    password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Konfirmasi kata sandi tidak sama",
    path: ["confirmPassword"],
  });
export type SetupInput = z.infer<typeof setupSchema>;

export const userCreateSchema = z
  .object({
    name: requiredText("Nama", 100),
    username,
    role: z.enum(["PEMILIK", "STAF"]),
    password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Konfirmasi kata sandi tidak sama",
    path: ["confirmPassword"],
  });
export type UserCreateInput = z.infer<typeof userCreateSchema>;

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Kata sandi lama wajib diisi"),
    newPassword: password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Konfirmasi kata sandi tidak sama",
    path: ["confirmPassword"],
  });
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;

/** Ubah string kosong menjadi null untuk disimpan. */
export function emptyToNull(v: string | null | undefined): string | null {
  const t = (v ?? "").trim();
  return t === "" ? null : t;
}
