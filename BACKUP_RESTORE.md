# Backup & Pemulihan

Data keuangan kos tidak boleh hilang. Sistem ini memakai **tiga lapis** perlindungan:

1. **Backup otomatis harian** di server (container `belanti-putri-backup`).
2. **Salinan ke disk lain** (USB/NAS) — opsional tetapi sangat disarankan.
3. **Unduh cadangan manual** dari aplikasi (Pengaturan → Cadangan Data) untuk disimpan di laptop/Google Drive.

Aturan praktis **3-2-1**: minimal 3 salinan, di 2 media berbeda, 1 di luar rumah.

> Skrip backup sudah diperiksa sintaksnya, tetapi **belum pernah dijalankan di server sungguhan**.
> Jalankan uji di bagian 4 sesaat setelah deploy, lalu rutin tiap bulan.

## 1. Isi setiap backup

Lokasi: `DATA_DIR/backups/` (di ZimaOS: `/DATA/AppData/belanti-putri/data/backups/`).

```
backups/
├── daily/     belanti-putri_harian_2026-12-08_020000.dump          ← database (pg_dump format custom)
│              belanti-putri_harian_2026-12-08_020000.uploads.tar.gz ← foto struk & logo (bila ada)
│              belanti-putri_harian_2026-12-08_020000.sha256        ← checksum kedua file di atas
├── monthly/   salinan backup tanggal 1 setiap bulan
├── manual/    backup manual, "sebelum-pulih", "sebelum-update" (TIDAK dihapus otomatis)
└── status/    last_success, last_error, offsite_error
```

Setiap backup **diverifikasi sebelum disimpan**: arsip harus bisa dibaca `pg_restore` dan berisi data
tabel kamar, penghuni, tagihan, pembayaran, pengeluaran, riwayat aktivitas, dan versi migrasi. Backup
yang gagal verifikasi dibuang dan dicatat di `status/last_error`.

## 2. Jadwal & retensi

| Pengaturan `.env` | Bawaan | Arti |
|---|---|---|
| `BACKUP_HOUR` | `2` | Backup harian setelah jam 02.00 (zona `TZ`) |
| `RETENTION_DAYS` | `30` | Backup harian disimpan 30 hari |
| `MONTHLY_RETENTION` | `12` | Backup bulanan disimpan ±12 bulan |

- Penjadwal memeriksa setiap 10 menit. Bila server mati saat jam backup, backup dibuat **begitu server
  menyala lagi** pada hari itu.
- Bila belum pernah ada backup sama sekali, backup pertama langsung dibuat saat container menyala.
- Healthcheck container `belanti-putri-backup` menjadi *unhealthy* bila backup terakhir yang berhasil
  berumur lebih dari 26 jam — tanda ada yang salah.

Cek kapan backup terakhir berhasil:

```bash
cat /DATA/AppData/belanti-putri/data/backups/status/last_success
cat /DATA/AppData/belanti-putri/data/backups/status/last_error 2>/dev/null   # kosong = tidak ada galat
docker compose logs --tail=30 belanti-putri-backup
```

## 3. Backup manual

```bash
docker exec belanti-putri-backup sh /scripts/backup.sh manual
```

Atau dari aplikasi: **Pengaturan → Cadangan Data → Unduh cadangan sekarang** (khusus Pemilik). Hasilnya file
`.dump` (database saja, tanpa foto struk) yang bisa disimpan di laptop / Google Drive. Kejadian
pengunduhan tercatat di Riwayat Aktivitas.

## 4. Menguji backup (lakukan tiap bulan)

Backup yang tidak pernah diuji belum tentu bisa dipulihkan. Skrip berikut memulihkan backup ke database
**sementara**, menampilkan ringkasan isinya, lalu menghapus database sementara itu. Database aplikasi
tidak disentuh sama sekali.

```bash
docker exec belanti-putri-backup sh /scripts/verify-backup.sh                          # backup terbaru
docker exec belanti-putri-backup sh /scripts/verify-backup.sh /backups/monthly/NAMA.dump
```

Hasil yang benar diakhiri `BACKUP VALID`, dengan jumlah kamar, penghuni, tagihan, pembayaran, dan total
uang diterima yang masuk akal (bandingkan dengan dashboard).

## 5. Salinan ke disk lain (off-site)

Backup di disk yang sama dengan database tidak menolong bila disk itu rusak. Pasang disk USB/NAS di
ZimaOS, lalu:

```bash
# contoh: disk USB terpasang di /media/USB-BACKUP
sudo mkdir -p /media/USB-BACKUP/belanti-putri
sudo touch /media/USB-BACKUP/belanti-putri/.belanti-offsite     # penanda "disk benar terpasang"
```

Di `.env`:

```
OFFSITE_ENABLED=true
OFFSITE_DIR=/media/USB-BACKUP/belanti-putri
```

lalu `docker compose up -d belanti-putri-backup`.

- Setelah setiap backup harian, file disalin ke `OFFSITE_DIR/backups/` dan checksum-nya dicek ulang.
- File penanda `.belanti-offsite` mencegah backup "off-site" diam-diam tertulis ke disk utama saat disk
  USB tidak tercolok. Bila penanda tidak ditemukan, backup utama tetap jalan dan peringatan ditulis ke
  `status/offsite_error`.
- **Ke luar rumah (cloud)**: salin isi `backups/monthly/` secara berkala ke Google Drive/OneDrive, atau
  gunakan fitur sinkronisasi/backup cloud di ZimaOS / `rclone` untuk folder `backups/`. Simpan juga satu
  salinan file `.env` di tempat aman (password manager) — tanpa itu Anda tetap bisa memulihkan data,
  tetapi harus membuat kata sandi database baru.

## 6. Memulihkan database

Lakukan bila data rusak/terhapus atau pindah ke server baru. **Semua perubahan setelah waktu backup akan
hilang dari aplikasi**, jadi pilih file backup terbaru yang masih benar.

```bash
cd /DATA/AppData/belanti-putri/app
docker compose stop belanti-putri-app                     # 1. hentikan aplikasi
docker exec belanti-putri-backup sh /scripts/restore.sh    # 2. lihat daftar backup yang ada
docker exec -it belanti-putri-backup sh /scripts/restore.sh /backups/daily/NAMA_FILE.dump
docker compose start belanti-putri-app                    # 3. nyalakan lagi
```

Yang dilakukan `restore.sh`:

1. Menolak berjalan bila aplikasi masih terhubung ke database.
2. Meminta Anda mengetik **PULIHKAN**.
3. Membuat backup pengaman kondisi sekarang (`backups/manual/belanti-putri_sebelum-pulih_*.dump`).
4. Memulihkan ke database **baru** lalu memeriksanya. Bila gagal, database aplikasi tidak berubah.
5. Menukar nama: database lama **tidak dihapus**, hanya diganti nama menjadi `belanti_putri_lama_<waktu>`.

Setelah memeriksa data di aplikasi dan yakin benar, hapus database lama:

```bash
docker exec belanti-putri-backup psql -d postgres -c '\l'           # lihat nama persisnya
docker exec belanti-putri-backup dropdb belanti_putri_lama_20261208_101500
```

### Membatalkan pemulihan (salah pilih file)

```bash
docker compose stop belanti-putri-app
docker exec belanti-putri-backup psql -d postgres -c 'ALTER DATABASE belanti_putri RENAME TO belanti_putri_salah;'
docker exec belanti-putri-backup psql -d postgres -c 'ALTER DATABASE belanti_putri_lama_20261208_101500 RENAME TO belanti_putri;'
docker compose start belanti-putri-app
```

### Memulihkan foto struk & logo

```bash
cd /DATA/AppData/belanti-putri/data
sudo mv uploads uploads_sebelum_pulih_$(date +%Y%m%d)
sudo mkdir uploads
sudo tar -xzf backups/daily/NAMA_FILE.uploads.tar.gz -C uploads
docker compose -f ../app/docker-compose.yml restart belanti-putri-app   # pemilik folder diperbaiki otomatis
```

### Memulihkan file hasil "Unduh cadangan" dari aplikasi

Salin file `.dump` ke `DATA_DIR/backups/manual/`, lalu jalankan `restore.sh` dengan path
`/backups/manual/NAMA_FILE.dump` seperti di atas.

## 7. Pindah ke server baru

1. Di server baru: pasang aplikasi sampai langkah 4 DEPLOYMENT.md (memakai `.env` lama atau baru),
   **jangan** buka `/setup`.
2. Salin file backup terbaru (`.dump` + `.uploads.tar.gz`) ke `DATA_DIR/backups/manual/`.
3. Jalankan pemulihan database dan foto seperti bagian 6.
4. Arahkan Public Hostname Cloudflare ke server baru.

## 8. Daftar periksa bulanan (5 menit)

- [ ] `status/last_success` berisi tanggal hari ini atau kemarin.
- [ ] `verify-backup.sh` → `BACKUP VALID`.
- [ ] Disk USB/off-site berisi backup terbaru (bila dipakai).
- [ ] Unduh satu cadangan dari aplikasi ke laptop/Google Drive.
- [ ] Sisa ruang disk cukup: `df -h /DATA`.
