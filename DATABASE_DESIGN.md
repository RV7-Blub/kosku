# Rancangan Database

PostgreSQL 16, dikelola dengan Prisma 7. Skema: [`prisma/schema.prisma`](prisma/schema.prisma).
Migrasi awal plus aturan tambahan level database: [`prisma/migrations/20261207135200_init/migration.sql`](prisma/migrations/20261207135200_init/migration.sql).

## Prinsip

| Prinsip | Penerapan |
|---|---|
| Uang tidak boleh meleset | Semua nominal disimpan sebagai **bilangan bulat Rupiah** (`Int`), tanpa desimal/float. Batas 1 miliar per nilai. |
| Tanggal tanpa geser zona waktu | Tanggal kalender (tanggal masuk, jatuh tempo, tanggal pengeluaran) memakai kolom `DATE`. Waktu kejadian (waktu bayar, log) memakai `timestamptz` dan diubah ke zona kos (bawaan Asia/Jakarta) saat ditampilkan/dilaporkan. |
| Periode tagihan jelas | Periode disimpan sebagai teks `YYYY-MM`, divalidasi CHECK regex. |
| Aturan penting dijaga **database**, bukan hanya aplikasi | Unique index parsial, CHECK constraint, trigger append-only, `FOR UPDATE` row lock. Bug di aplikasi pun tidak bisa membuat tagihan dobel atau mengubah pembayaran lama. |
| Riwayat tidak pernah ditimpa | Harga sewa per periode, riwayat hunian kamar, snapshot kwitansi, pembatalan sebagai baris baru, hapus pengeluaran = arsip. |
| Relasi keuangan tidak bisa terhapus berantai | Semua relasi ke data keuangan `ON DELETE RESTRICT`. |

## Diagram relasi

```mermaid
erDiagram
  User ||--o{ Session : "login"
  User ||--o{ ActivityLog : "melakukan"
  Room ||--o{ Tenant : "ditempati (kamar saat ini)"
  Room ||--o{ Occupancy : "riwayat hunian"
  Tenant ||--o{ Occupancy : "riwayat hunian"
  Tenant ||--o{ TenantRentRate : "harga sewa per periode"
  Tenant ||--o{ Invoice : "ditagih"
  Room ||--o{ Invoice : "kamar saat ditagih"
  Invoice ||--o{ Payment : "dibayar"
  Payment |o--o| Payment : "dibatalkan oleh (PEMBATALAN)"
  User ||--o{ Payment : "mencatat"
  User ||--o{ Invoice : "membuat / membatalkan"
  User ||--o{ Expense : "mencatat / mengarsipkan"
```

## Tabel

### `User`, `Session`
- `User`: `username` unik, `passwordHash` (bcrypt cost 12), `role` (`PEMILIK` | `STAF`), `isActive`, `lastLoginAt`.
- `Session`: hanya **hash SHA-256** token yang disimpan (`tokenHash` unik) — token asli ada di cookie
  httpOnly saja. `expiresAt`, `ipAddress`, `userAgent`. Ganti kata sandi menghapus sesi lain.
- Pengguna tidak pernah dihapus (relasi ke catatan keuangan), hanya dinonaktifkan. Pemilik terakhir
  dan diri sendiri tidak bisa dinonaktifkan.

### `Room`
`number` unik, `name`, `monthlyRent` (harga standar kamar), `description` (fasilitas), `notes`, `status`
(`KOSONG` | `TERISI` | `PERBAIKAN` | `TIDAK_TERSEDIA`). Status `TERISI` diatur otomatis dari hunian aktif.
Kamar yang punya riwayat tidak bisa dihapus (sarankan status "Tidak tersedia").

### `Tenant`
Data diri, telepon/WA, kontak darurat, `roomId` (kamar saat ini, kosong setelah keluar), `moveInDate`,
`moveOutDate`, `monthlyRent` (harga yang berlaku sekarang, untuk tampilan), `dueDay` (1–28), `deposit`,
`status` (`AKTIF` | `KELUAR`). Penghuni yang sudah punya tagihan/pembayaran tidak bisa dihapus.

### `TenantRentRate` — riwayat harga sewa
Satu baris per perubahan harga: `effectivePeriod` (`YYYY-MM`) + `amount`, unik per (penghuni, periode).
Harga untuk periode P = baris dengan `effectivePeriod` terbesar yang ≤ P. Mengubah harga **tidak pernah**
mengubah tagihan yang sudah dibuat; aplikasi hanya memberi tahu tagihan mana yang sudah ada.

### `Occupancy` — riwayat hunian kamar
(`tenantId`, `roomId`, `startDate`, `endDate`). `endDate IS NULL` = sedang menempati.
Unique index parsial menjamin **satu kamar hanya satu penghuni aktif** dan **satu penghuni hanya satu
kamar aktif**. Pindah kamar = menutup baris lama + membuka baris baru.

### `Invoice` — tagihan
`number` unik (`INV/YYYYMM/0001`), `period`, `invoiceDate`, `dueDate`, `rentAmount`,
`additionalCharges` + catatan, `discount` + catatan, `totalAmount`, `amountPaid`, `status`
(`BELUM_DIBAYAR` | `SEBAGIAN` | `LUNAS` | `BATAL`), alasan/pembatal/waktu pembatalan.

- **Tidak ada tagihan dobel**: unique index parsial
  `Invoice_tenant_period_active_key (tenantId, period) WHERE status <> 'BATAL'`.
  Membuat tagihan bulanan berkali-kali atau dari dua HP sekaligus tetap menghasilkan satu tagihan.
- CHECK `Invoice_amounts_valid`: `totalAmount = rentAmount + additionalCharges − discount`,
  `0 ≤ amountPaid ≤ totalAmount`, semua nominal ≥ 0 → kelebihan bayar mustahil tersimpan.
- `status` dihitung dari `amountPaid`: 0 → Belum dibayar, < total → **Sebagian** (tidak pernah dianggap
  lunas), ≥ total → Lunas. "Terlambat" bukan status tersimpan, melainkan tampilan: jatuh tempo < hari
  ini dan belum lunas.
- Tagihan hanya bisa dibatalkan bila belum ada uang masuk (`amountPaid = 0`); biaya hanya bisa diubah
  bila total baru ≥ yang sudah dibayar.
- Penghuni yang keluar tidak ikut pembuatan tagihan bulanan untuk periode setelah keluar.

### `Payment` — pembayaran (buku besar, hanya bisa ditambah)
`transactionNumber` unik (`TRX-YYYYMMDD-0001`), `receiptNumber` unik (`KW/YYYYMM/0001`, hanya untuk
pembayaran), `idempotencyKey` unik, `kind` (`PEMBAYARAN` | `PEMBATALAN`), `paidAt` (timestamptz),
`amount`, `method` (`TUNAI` | `TRANSFER` | `LAINNYA`), `notes`, `recordedById`.

- **Snapshot kwitansi**: `invoiceTotal`, `paidBefore`, `balanceAfter`, `statusAfter` disimpan saat
  pembayaran dicatat → cetak ulang kwitansi bertahun-tahun kemudian tetap menampilkan angka yang sama.
  Cetak ulang hanya membaca, tidak menulis apa pun.
- **Anti-dobel**: formulir membuat `idempotencyKey` acak sekali; klik ganda / jaringan mengulang
  permintaan → database menolak kunci kedua dan aplikasi mengembalikan pembayaran yang pertama.
- **Append-only**: trigger `Payment_append_only` menolak setiap `UPDATE`/`DELETE`.
- **Koreksi = pembatalan**: baris baru `kind = PEMBATALAN` dengan `amount` negatif dan `reversalOfId`
  menunjuk pembayaran asli (unik → satu pembayaran hanya bisa dibatalkan sekali), wajib alasan.
  CHECK `Payment_amount_sign`: PEMBAYARAN > 0 tanpa `reversalOfId`; PEMBATALAN < 0 dengan `reversalOfId`.
- Pemasukan = `SUM(amount)` pembayaran menurut `paidAt` → otomatis berkurang oleh pembatalan, dan tagihan
  yang belum dibayar tidak pernah terhitung.

### `Expense` — pengeluaran
`number` unik (`PGL/YYYYMM/0001`), `date`, `category` (Listrik, Air, Internet, Kebersihan, Perbaikan,
Pemeliharaan, Perlengkapan, Lainnya), `description`, `amount`, `method`, `notes`, lampiran
(`attachmentPath`/`Name`/`Mime`, berkas disimpan di folder unggahan dengan nama acak).
Hapus = **soft delete** (`deletedAt`, `deletedById`, `deleteReason`) dan tidak dihitung di laporan.
Koreksi wajib alasan; nilai sebelum/sesudah dicatat di Riwayat Aktivitas.

### `ActivityLog` — jejak audit
`userId`, `userName` (disalin, tetap terbaca bila nama berubah), `action`, `entityType`, `entityId`,
`description`, `details` (JSON: nilai sebelum/sesudah, alasan), `ipAddress`, `createdAt`.
Trigger `ActivityLog_append_only` menolak `UPDATE`/`DELETE`. Mencatat login (berhasil/gagal), logout,
semua perubahan data, pembatalan, ubah pengaturan, unduh cadangan, reset kata sandi dari server.

### `AppSettings`, `Counter`
- `AppSettings`: satu baris saja (CHECK `id = 1`): nama kos, alamat, telepon, nama pemilik, logo, catatan
  kwitansi, jatuh tempo bawaan, mata uang, zona waktu.
- `Counter`: nomor urut dokumen per kunci (mis. `INV-202612`). Diambil dengan
  `INSERT … ON CONFLICT DO UPDATE … RETURNING` di dalam transaksi → nomor tidak pernah dobel walau
  diminta bersamaan.

## Transaksi & penguncian

Setiap operasi uang berjalan dalam satu transaksi database:

| Operasi | Isi transaksi |
|---|---|
| Catat pembayaran | kunci baris tagihan (`SELECT … FOR UPDATE`) → cek status & sisa → nomor TRX/KW → simpan pembayaran + snapshot → perbarui `amountPaid`/`status` tagihan → log |
| Batalkan pembayaran | kunci tagihan → cek belum pernah dibatalkan → baris PEMBATALAN → hitung ulang tagihan → log |
| Buat tagihan bulanan | per penghuni: hitung harga periode → nomor INV → simpan → log; bentrok unique index = dilewati (sudah ada) |
| Pindah kamar / keluar | tutup & buka `Occupancy`, sinkron status kamar, log |

Bila listrik padam di tengah transaksi, PostgreSQL membatalkan seluruh transaksi itu — tidak ada data
setengah jadi.

## Migrasi

- Pengembangan: ubah `schema.prisma` → `npm run db:migrate` (membuat folder migrasi baru).
- Produksi: container aplikasi menjalankan `prisma migrate deploy` setiap kali menyala; hanya migrasi
  yang belum diterapkan yang dijalankan.
- Aturan SQL tambahan (index parsial, CHECK, trigger) ditulis manual di file `migration.sql` karena tidak
  bisa diungkapkan di `schema.prisma`. Pertahankan saat membuat migrasi baru.
