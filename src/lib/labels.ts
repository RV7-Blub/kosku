// Label bahasa Indonesia untuk nilai enum. Aman dipakai di client maupun server.

export const ROOM_STATUS_LABEL = {
  KOSONG: "Kosong",
  TERISI: "Terisi",
  PERBAIKAN: "Dalam perbaikan",
  TIDAK_TERSEDIA: "Tidak tersedia",
} as const;
export type RoomStatusValue = keyof typeof ROOM_STATUS_LABEL;

export const TENANT_STATUS_LABEL = {
  AKTIF: "Aktif",
  KELUAR: "Sudah keluar",
} as const;
export type TenantStatusValue = keyof typeof TENANT_STATUS_LABEL;

export const INVOICE_STATUS_LABEL = {
  BELUM_DIBAYAR: "Belum dibayar",
  SEBAGIAN: "Dibayar sebagian",
  LUNAS: "Lunas",
  BATAL: "Dibatalkan",
  TERLAMBAT: "Terlambat",
} as const;
export type InvoiceStatusValue = "BELUM_DIBAYAR" | "SEBAGIAN" | "LUNAS" | "BATAL";
export type InvoiceDisplayStatus = keyof typeof INVOICE_STATUS_LABEL;

export const PAYMENT_METHOD_LABEL = {
  TUNAI: "Tunai",
  TRANSFER: "Transfer bank",
  LAINNYA: "Lainnya",
} as const;
export type PaymentMethodValue = keyof typeof PAYMENT_METHOD_LABEL;

export const PAYMENT_KIND_LABEL = {
  PEMBAYARAN: "Pembayaran",
  PEMBATALAN: "Pembatalan",
} as const;

/** Isi baris "Untuk pembayaran" di kwitansi. */
export function receiptPurpose(p: { isDownPayment: boolean; periodLabel: string; invoiceNumber: string }) {
  return p.isDownPayment
    ? `DP / uang muka sewa kos periode ${p.periodLabel} (${p.invoiceNumber})`
    : `Sewa kos periode ${p.periodLabel} (${p.invoiceNumber})`;
}

/** Label jenis transaksi untuk tabel & laporan: DP ditampilkan terpisah dari pembayaran biasa. */
export function paymentKindLabel(p: { kind: keyof typeof PAYMENT_KIND_LABEL; isDownPayment?: boolean | null }) {
  if (p.kind === "PEMBATALAN") return p.isDownPayment ? "Pembatalan DP" : "Pembatalan";
  return p.isDownPayment ? "DP / uang muka" : "Pembayaran";
}

export const EXPENSE_CATEGORY_LABEL = {
  LISTRIK: "Listrik",
  AIR: "Air",
  INTERNET: "Internet",
  KEBERSIHAN: "Kebersihan",
  PERBAIKAN: "Perbaikan",
  PEMELIHARAAN: "Pemeliharaan",
  PERLENGKAPAN: "Perlengkapan",
  LAINNYA: "Lainnya",
} as const;
export type ExpenseCategoryValue = keyof typeof EXPENSE_CATEGORY_LABEL;

export const USER_ROLE_LABEL = {
  PEMILIK: "Pemilik",
  STAF: "Staf",
} as const;

export const ENTITY_LABEL: Record<string, string> = {
  AUTH: "Masuk/Keluar",
  ROOM: "Kamar",
  TENANT: "Penghuni",
  INVOICE: "Tagihan",
  PAYMENT: "Pembayaran",
  EXPENSE: "Pengeluaran",
  SETTINGS: "Pengaturan",
  USER: "Pengguna",
  BACKUP: "Cadangan data",
};

export const ACTION_LABEL: Record<string, string> = {
  LOGIN: "Masuk",
  LOGIN_FAILED: "Gagal masuk",
  LOGOUT: "Keluar",
  SETUP: "Penyiapan awal",
  ROOM_CREATE: "Tambah kamar",
  ROOM_UPDATE: "Ubah kamar",
  ROOM_DELETE: "Hapus kamar",
  TENANT_CREATE: "Tambah penghuni",
  TENANT_UPDATE: "Ubah penghuni",
  TENANT_RENT_CHANGE: "Ubah harga sewa",
  TENANT_TRANSFER: "Pindah kamar",
  TENANT_MOVE_OUT: "Penghuni keluar",
  TENANT_DELETE: "Hapus penghuni",
  INVOICE_GENERATE: "Buat tagihan bulanan",
  INVOICE_CREATE: "Buat tagihan",
  INVOICE_ADJUST: "Ubah biaya tagihan",
  INVOICE_CANCEL: "Batalkan tagihan",
  PAYMENT_CREATE: "Catat pembayaran",
  PAYMENT_REVERSE: "Batalkan pembayaran",
  EXPENSE_CREATE: "Catat pengeluaran",
  EXPENSE_UPDATE: "Koreksi pengeluaran",
  EXPENSE_DELETE: "Hapus pengeluaran",
  SETTINGS_UPDATE: "Ubah pengaturan",
  USER_CREATE: "Tambah pengguna",
  USER_UPDATE: "Ubah pengguna",
  PASSWORD_CHANGE: "Ganti kata sandi",
  PASSWORD_RESET: "Reset kata sandi (server)",
  BACKUP_EXPORT: "Unduh cadangan",
};
