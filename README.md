# Kosku — Sistem Manajemen Kos

Aplikasi web untuk mengelola kos (10–20 kamar), dibuat pertama kali untuk kos putri **Belanti Putri**:
data kamar, penghuni, tagihan sewa bulanan, pembayaran (termasuk cicilan), kwitansi A4/PDF, pengeluaran,
laporan keuangan (PDF/Excel), pengingat WhatsApp, riwayat aktivitas, dan backup otomatis.

> Nama kos, alamat, dan logo yang tampil di aplikasi & kwitansi diatur di menu **Pengaturan**.
> Nama teknis di Docker (`belanti-putri-app`, `belanti-putri-db`, `belanti-putri-backup`) dan nama
> database (`belanti_putri`) sengaja tidak diubah, agar server yang sudah terpasang tetap cocok.

Antarmuka berbahasa Indonesia, mata uang Rupiah, zona waktu Asia/Jakarta, huruf dan tombol besar agar
nyaman dipakai pemilik berusia 50+ di HP maupun laptop.

| Dokumen | Isi |
|---|---|
| [USER_GUIDE.md](USER_GUIDE.md) | Panduan pemakaian sehari-hari untuk pemilik kos (bahasa sederhana) |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Memasang di server ZimaOS dengan Docker + Cloudflare Tunnel |
| [BACKUP_RESTORE.md](BACKUP_RESTORE.md) | Backup otomatis, uji backup, pemulihan, salinan off-site |
| [DATABASE_DESIGN.md](DATABASE_DESIGN.md) | Rancangan database dan aturan keuangan yang dijaga |

## Masalah yang diselesaikan

Kos kecil biasanya dikelola dengan buku tulis, kwitansi tulis tangan, dan catatan di HP. Cara ini
rawan masalah:

| Masalah | Cara Kosku menyelesaikannya |
|---|---|
| Lupa siapa yang sudah bayar dan siapa yang belum | Setiap tagihan punya status jelas (Belum dibayar, Sebagian, Lunas, Terlambat), dan tagihan terlambat langsung tampil di Dashboard |
| Penghuni membayar dicicil, sisa utangnya jadi kabur | Pembayaran sebagian dicatat terpisah, sisa tagihan dihitung otomatis setelah setiap pembayaran |
| Tagihan atau pembayaran tercatat dua kali | Tagihan bulanan tidak pernah dobel walau tombolnya ditekan berkali-kali; pembayaran anti-dobel walau terklik dua kali atau internet lambat |
| Catatan keuangan bisa dicoret atau diubah diam-diam | Pembayaran tidak bisa dihapus, hanya dibatalkan dengan alasan; semua tindakan masuk Riwayat Aktivitas yang tidak bisa diubah |
| Kwitansi tulis tangan lama dan mudah hilang | Kwitansi A4/PDF lengkap dengan terbilang, bisa dicetak ulang kapan saja |
| Sungkan atau lupa menagih penghuni | Tombol pengingat WhatsApp dengan pesan sopan yang sudah terisi |
| Tidak tahu untung atau rugi tiap bulan | Laporan pemasukan, pengeluaran, laba bersih, piutang, dan hunian per periode, bisa diekspor ke PDF dan Excel |
| Data hilang kalau HP atau buku rusak | Data tersimpan di server dengan backup otomatis yang bisa diuji dan dipulihkan |

## Panduan singkat pemakaian

Panduan lengkap ada di [USER_GUIDE.md](USER_GUIDE.md). Alur dasarnya:

1. **Sekali di awal**: buka **Pengaturan** untuk mengisi nama kos, alamat, nomor WA, dan logo. Lalu
   tambahkan semua kamar di **Data Kamar**, dan penghuni di **Data Penghuni** (pilih kamar, harga sewa,
   dan tanggal jatuh tempo).
2. **Awal bulan**: **Tagihan Sewa** → **Buat tagihan bulanan** → pilih bulan. Tagihan untuk semua
   penghuni aktif dibuat sekaligus.
3. **Mengingatkan penghuni**: tekan tombol hijau **Kirim pengingat WA** di Dashboard atau Tagihan Sewa,
   periksa pesannya, lalu kirim dari WhatsApp.
4. **Saat penghuni membayar**: **Pembayaran** → **Catat pembayaran** → pilih tagihan, isi jumlah uang,
   pilih Tunai atau Transfer → **Simpan pembayaran**. Kwitansi bisa langsung dicetak atau diunduh PDF.
5. **Ada pengeluaran** (listrik, air, perbaikan): catat di **Pengeluaran**, lampirkan foto struk bila ada.
6. **Akhir bulan**: buka **Laporan**, pilih periode, lalu ekspor ke PDF atau Excel bila perlu.
7. **Salah catat**: jangan khawatir. Pembayaran yang salah cukup **dibatalkan** dengan alasan lalu dicatat
   ulang; jejaknya tetap tersimpan di **Riwayat Aktivitas**.

## Fitur

- **Dashboard**: pemasukan, pengeluaran, laba bersih, piutang, tingkat hunian, grafik 12 bulan, tagihan terlambat
  dan jatuh tempo dekat (dengan tombol WhatsApp), peta kamar.
- **Kamar**: tambah/ubah, status (kosong, terisi, perbaikan, tidak tersedia), riwayat penghuni per kamar.
- **Penghuni**: data diri, kontak darurat, deposit, tanggal jatuh tempo, ubah harga sewa (berlaku mulai bulan
  tertentu, tagihan lama tidak berubah), pindah kamar, keluar kos (riwayat tetap tersimpan).
- **Tagihan**: buat tagihan bulanan sekaligus (aman diklik berkali-kali, tidak pernah dobel), tagihan manual,
  biaya tambahan & potongan, pembatalan dengan alasan, status Belum dibayar / Sebagian / Lunas / Terlambat.
- **Pembayaran**: tunai/transfer, pembayaran sebagian, anti-dobel (klik ganda/jaringan lambat), kwitansi A4 &
  PDF dengan terbilang, cetak ulang tanpa membuat transaksi baru, koreksi hanya lewat pembatalan yang tercatat.
- **Pengeluaran**: kategori, lampiran foto struk/PDF, koreksi dengan alasan, hapus = arsip (tetap tercatat).
- **Laporan**: hari ini, bulan ini, bulan lalu, per tahun, rentang bebas; ekspor PDF dan Excel.
- **Riwayat Aktivitas**: catatan siapa melakukan apa dan kapan — tidak bisa diubah atau dihapus, bahkan dari database.
- **Pengaturan**: identitas kos, logo, catatan kwitansi, jatuh tempo bawaan, pengguna (pemilik/staf), ganti
  kata sandi, unduh cadangan database.

## Teknologi

- **Next.js 16** (App Router, Server Actions, output standalone), **React 19**, **TypeScript**
- **PostgreSQL 16** + **Prisma 7** (driver adapter `pg`), aturan penting juga dijaga di level database
  (unique index parsial, CHECK constraint, trigger append-only)
- **Tailwind CSS 4** + **shadcn/ui**, **Recharts**, **react-hook-form** + **Zod**
- **@react-pdf/renderer** (kwitansi & laporan PDF), **ExcelJS** (laporan Excel)
- Autentikasi sendiri: bcrypt (cost 12), sesi di database (cookie httpOnly), pembatasan percobaan login
- **Vitest** (uji logika bisnis terhadap PostgreSQL sungguhan), **Docker Compose**

## Menjalankan untuk pengembangan (Windows/macOS/Linux)

Butuh Node.js 22+ (diuji dengan Node 26). Tidak perlu memasang PostgreSQL: skrip `db:dev` menjalankan
PostgreSQL 16 tertanam (embedded) di port 54329.

```bash
npm install
cp .env.example .env            # lalu sesuaikan bila perlu (nilai bawaan sudah cocok untuk lokal)
npm run db:dev                  # terminal 1: database lokal (biarkan berjalan)
npx prisma migrate deploy       # terminal 2: buat tabel
npm run db:seed                 # data contoh (akun: pemilik / belanti12345)
npm run dev                     # buka http://localhost:3000
```

Tanpa data contoh, buka `/setup` dan masukkan `SETUP_TOKEN` dari `.env` untuk membuat akun pemilik pertama.

| Perintah | Kegunaan |
|---|---|
| `npm run dev` | Server pengembangan |
| `npm run build` / `npm start` | Build & jalankan mode produksi |
| `npm test` | 29 uji otomatis (memakai database uji terpisah / sementara) |
| `npm run typecheck` / `npm run lint` | Pemeriksaan TypeScript & ESLint |
| `npm run db:migrate` | Membuat migrasi baru setelah mengubah `prisma/schema.prisma` |
| `npm run reset-password -- <username>` | Reset kata sandi dari terminal (lupa kata sandi) |

## Pengujian otomatis

`npm test` menjalankan uji terhadap PostgreSQL sungguhan (database `TEST_DATABASE_URL`, atau PostgreSQL
sementara bila kosong). Skenario wajib yang diuji:

1. Membuat penghuni baru
2. Menempatkan penghuni ke kamar (satu kamar tidak bisa dua penghuni)
3. Membuat tagihan bulanan
4. Tidak membuat tagihan ganda, termasuk dua permintaan bersamaan
5. Pembayaran penuh → lunas
6. Pembayaran sebagian tidak dianggap lunas; kelebihan bayar ditolak
7. Sisa tagihan benar setelah setiap pembayaran
8. Cetak ulang kwitansi tidak membuat transaksi
9. Pemasukan bulanan = uang yang benar-benar diterima
10. Tagihan belum dibayar tidak dihitung pemasukan
11. Menghitung pengeluaran
12. Arus kas bersih
13. Penghuni keluar: riwayat tetap ada dan tidak ditagih lagi
14. Transaksi yang sama tidak diproses dua kali (klik ganda / jaringan mengulang)
15. Pembatalan pembayaran menyimpan transaksi asli + jejak audit (database menolak perubahan langsung)

Ditambah: perubahan harga sewa tidak mengubah tagihan lama, deteksi tagihan terlambat, biaya tambahan dan
potongan, rentang laporan, format Rupiah, terbilang, tanggal & zona waktu, nomor WhatsApp, dan penguncian
login setelah 5 kali gagal.

## Struktur folder

```
src/app/(app)/        halaman setelah login (dashboard, kamar, penghuni, tagihan, ...)
src/app/(auth)/       login & penyiapan awal
src/app/(print)/      halaman cetak kwitansi A4
src/app/actions/      server actions (semua perubahan data)
src/app/api/          PDF, Excel, berkas, cadangan, health check
src/lib/services/     logika bisnis (transaksi database, aturan keuangan)
src/lib/pdf, excel/   pembuat kwitansi & laporan
prisma/               skema, migrasi (berisi constraint & trigger tambahan), seed
docker/               entrypoint, alat migrasi, skrip backup/verifikasi/pemulihan
tests/                uji otomatis
```

## Keamanan singkat

- Kata sandi di-hash bcrypt; token sesi disimpan sebagai hash SHA-256; cookie `httpOnly`, `SameSite=Lax`,
  `Secure` di produksi.
- Login dibatasi 5 kali gagal per 15 menit (per IP dan per nama pengguna); semua upaya gagal tercatat.
- Akun pertama hanya bisa dibuat dengan `SETUP_TOKEN` dan hanya bila belum ada pengguna sama sekali.
- Semua halaman & API (kecuali login, setup, health, logo) mewajibkan login; data berbahaya (pengguna,
  pengaturan, cadangan) hanya untuk peran **Pemilik**.
- Berkas unggahan dicek dari isinya (bukan nama), maks 3 MB, disimpan di luar folder publik.
- Header keamanan (CSP, X-Frame-Options, nosniff), database tidak dibuka ke jaringan.
