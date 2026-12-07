# Deployment — ZimaOS + Docker + Cloudflare Tunnel

Panduan memasang Belanti Putri di server rumah ZimaOS yang **sudah menjalankan aplikasi lain** (misalnya
Immich di port 2283). Semua langkah dirancang agar tidak menyentuh container, volume, jaringan, atau port
milik aplikasi lain.

> **Status:** konfigurasi ini sudah disiapkan dan diuji sebagian (build produksi standalone, migrasi lewat
> paket alat, sintaks skrip). Image Docker dan skrip backup **belum pernah dijalankan di server ZimaOS
> sungguhan**, jadi lakukan pemeriksaan di bagian 7 setelah memasang.

## 0. Gambaran

```
Internet ──► Cloudflare (HTTPS) ──► cloudflared (tunnel) ──► belanti-putri-app :3080 ─┐
                                                                                        │ jaringan
                               belanti-putri-backup ──► belanti-putri-db (tanpa port) ◄┘ belanti-net
```

| Container | Image | Port ke luar | Data di server |
|---|---|---|---|
| `belanti-putri-db` | postgres:16-alpine | **tidak ada** | `DATA_DIR/postgres` |
| `belanti-putri-app` | dibangun dari Dockerfile | `APP_PORT` (bawaan 3080) | `DATA_DIR/uploads` |
| `belanti-putri-backup` | postgres:16-alpine | tidak ada | `DATA_DIR/backups` |

- Proyek compose: `belanti-putri`; jaringan: `belanti-net` (khusus aplikasi ini).
- Semua container `restart: unless-stopped` → otomatis menyala lagi setelah server restart/listrik padam.
- Data memakai folder biasa (bind mount), bukan volume Docker bernama, sehingga mudah dibackup dan tidak
  bertabrakan dengan volume aplikasi lain.

Struktur folder yang disarankan di ZimaOS:

```
/DATA/AppData/belanti-putri/
├── app/        ← source code + docker-compose.yml + .env
└── data/       ← DATA_DIR
    ├── postgres/   database (jangan diutak-atik manual)
    ├── uploads/    foto struk & logo
    └── backups/    daily/, monthly/, manual/, status/
```

## 1. Periksa server dulu (hanya membaca, tidak mengubah apa pun)

Masuk ke server lewat SSH (aktifkan SSH di pengaturan ZimaOS bila belum), lalu jalankan dan **catat hasilnya**:

```bash
uname -m                          # arsitektur (x86_64 / aarch64)
docker version --format '{{.Server.Version}}'
docker compose version            # wajib Compose v2
df -h /DATA                       # sisa ruang disk (butuh ±3 GB untuk build + data)
free -h                           # sisa RAM (aplikasi ini ±600 MB–1 GB saat berjalan)

docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Ports}}\t{{.Status}}'
docker network ls
docker volume ls
ss -tlnp | sort                   # atau: netstat -tlnp — port yang sudah dipakai
ls /DATA/AppData/                 # folder aplikasi yang sudah ada
docker ps --filter name=cloudflared --format '{{.Names}} {{.Image}} {{.Networks}}'
```

Pastikan sebelum lanjut:

- [ ] Tidak ada container bernama `belanti-putri-*` dan tidak ada jaringan `belanti-net`.
- [ ] Port pilihan (bawaan **3080**) belum dipakai: `ss -tlnp | grep :3080` harus kosong. Bila terpakai,
      pilih port lain untuk `APP_PORT`. **Jangan** memakai 2283 (Immich), 5432, 80, atau 443.
- [ ] Folder `/DATA/AppData/belanti-putri` belum ada (atau memang kosong).
- [ ] Ruang disk cukup.
- [ ] Catat bagaimana cloudflared berjalan (container? jaringan `host` atau `bridge`?) — dipakai di bagian 5.

## 2. Salin aplikasi ke server

Dari laptop Windows (PowerShell, di folder induk proyek), buat arsip **tanpa** `node_modules`, `.next`,
`data`, dan `.env`:

```powershell
tar --exclude=node_modules --exclude=.next --exclude=data --exclude=backups --exclude=.env --exclude=.git -czf belanti-putri.tar.gz belanti-putri
scp belanti-putri.tar.gz USER@IP-SERVER:/tmp/
```

Di server:

```bash
sudo mkdir -p /DATA/AppData/belanti-putri/data
sudo tar -xzf /tmp/belanti-putri.tar.gz -C /DATA/AppData/belanti-putri
sudo mv /DATA/AppData/belanti-putri/belanti-putri /DATA/AppData/belanti-putri/app
cd /DATA/AppData/belanti-putri/app
```

(Alternatif: simpan proyek di repositori Git privat lalu `git clone` ke folder `app`.)

## 3. Isi file `.env`

```bash
cp .env.example .env
openssl rand -hex 24   # → tempel sebagai POSTGRES_PASSWORD
openssl rand -hex 16   # → tempel sebagai SETUP_TOKEN
nano .env
chmod 600 .env
```

Yang wajib diperiksa:

| Variabel | Nilai |
|---|---|
| `POSTGRES_PASSWORD` | acak, huruf & angka saja (hasil `openssl rand -hex 24`) |
| `SETUP_TOKEN` | acak, minimal 8 karakter |
| `COOKIE_SECURE` | `true` (akses lewat HTTPS Cloudflare). Lihat catatan di bawah. |
| `APP_PORT` | port bebas hasil pemeriksaan bagian 1 (bawaan 3080) |
| `APP_BIND` | `0.0.0.0` (boleh dari LAN) atau `127.0.0.1` (hanya dari server itu sendiri) |
| `DATA_DIR` | `/DATA/AppData/belanti-putri/data` |
| `BACKUP_HOUR`, `RETENTION_DAYS` | jam backup harian & lama penyimpanan |

> **COOKIE_SECURE=true** berarti login hanya bisa lewat **https://** (alamat Cloudflare). Membuka
> `http://IP-SERVER:3080` di jaringan rumah akan menampilkan halaman login, tetapi login tidak akan
> bertahan. Bila ingin memakai lewat LAN tanpa HTTPS, set `false` — dengan konsekuensi cookie bisa disadap
> di jaringan yang sama. Disarankan tetap `true` dan selalu memakai alamat Cloudflare.

**Jangan** mengubah `POSTGRES_PASSWORD` setelah database pertama kali dibuat (PostgreSQL hanya membacanya
saat inisialisasi). Bila terpaksa mengganti, ganti juga di dalam database dengan `ALTER USER`.

## 4. Build dan jalankan

```bash
cd /DATA/AppData/belanti-putri/app
docker compose config --quiet && echo "konfigurasi OK"   # memeriksa .env tanpa menjalankan apa pun
docker compose build            # pertama kali ±5–15 menit (mengunduh paket npm)
docker compose up -d
docker compose ps               # tunggu sampai ketiganya "healthy"
docker compose logs -f belanti-putri-app    # Ctrl+C untuk keluar
```

Log yang benar berisi `Menerapkan migrasi database...`, `All migrations have been successfully applied`
(atau `No pending migrations`), lalu `Ready`.

Cek dari server:

```bash
curl -s http://127.0.0.1:3080/api/health      # → {"status":"ok"}
```

Perintah `docker compose` di atas hanya bekerja pada proyek `belanti-putri` (folder ini). Jangan pernah
menjalankan `docker compose down -v`, `docker system prune --volumes`, atau `docker volume prune` di
server ini — perintah itu bisa menghapus data aplikasi lain (Immich).

## 5. Cloudflare Tunnel (akses dari internet lewat HTTPS)

Di dasbor Cloudflare **Zero Trust → Networks → Tunnels**.

### A. Sudah ada tunnel/cloudflared di server (umum bila Immich sudah diakses lewat Cloudflare)

1. Pilih tunnel yang sudah ada → **Public Hostname** → **Add a public hostname**.
2. Subdomain: misalnya `kos`; Domain: domain Anda → hasilnya `https://kos.domainanda.com`.
3. Service: **HTTP** dan URL sesuai cara cloudflared berjalan (lihat catatan bagian 1):
   - cloudflared di jaringan `host` atau terpasang langsung di ZimaOS → `localhost:3080`
     (boleh set `APP_BIND=127.0.0.1` agar aplikasi tidak terbuka di LAN).
   - cloudflared container di jaringan `bridge` → `IP-LAN-SERVER:3080` (mis. `192.168.1.10:3080`),
     dengan `APP_BIND=0.0.0.0`.
4. Simpan. Hostname Immich yang sudah ada tidak perlu diubah sama sekali.

### B. Belum ada tunnel

1. **Create a tunnel** → Cloudflared → beri nama `belanti-putri` → salin token yang ditampilkan.
2. Jalankan cloudflared khusus aplikasi ini, tersambung ke jaringan `belanti-net`:
   ```bash
   docker run -d --name belanti-putri-tunnel --restart unless-stopped --network belanti-net \
     cloudflare/cloudflared:latest tunnel --no-autoupdate run --token TOKEN_DARI_CLOUDFLARE
   ```
3. Public Hostname: subdomain `kos`, Service **HTTP** `belanti-putri-app:3000`.
   Dengan cara ini port aplikasi boleh hanya `APP_BIND=127.0.0.1`.

### Pengamanan tambahan (disarankan)

- **Cloudflare Access**: Zero Trust → Access → Applications → Self-hosted → `kos.domainanda.com`,
  policy *Allow* email pemilik saja (kode OTP via email). Ini lapisan kedua sebelum halaman login aplikasi.
- SSL/TLS mode di Cloudflare: **Full**. "Always Use HTTPS": aktif.
- Bila muncul galat *Invalid Server Actions request* saat menyimpan formulir, isi
  `ALLOWED_ORIGINS=kos.domainanda.com` di `.env`, lalu `docker compose up -d`.

## 6. Penyiapan awal akun pemilik

1. Buka `https://kos.domainanda.com/setup`.
2. Masukkan **kode penyiapan** (nilai `SETUP_TOKEN` dari `.env`), nama, nama pengguna, dan kata sandi
   (minimal 10 karakter, huruf + angka).
3. Setelah akun pertama dibuat, halaman `/setup` otomatis tertutup selamanya. Boleh mengganti
   `SETUP_TOKEN` di `.env` dengan nilai acak baru.
4. Masuk ke **Pengaturan**: isi nama kos, alamat, nomor HP/WA, nama pemilik, logo, catatan kwitansi.
5. Tambahkan kamar, lalu penghuni (lihat USER_GUIDE.md).

## 7. Pemeriksaan setelah deploy (wajib, sebelum dipakai sungguhan)

```bash
docker compose ps                                        # 3 container: Up (healthy)
docker port belanti-putri-db                             # harus KOSONG (DB tidak terbuka)
docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' belanti-putri-app belanti-putri-db belanti-putri-backup
                                                         # → unless-stopped (3x)
docker exec belanti-putri-app pg_dump --version          # pg_dump (PostgreSQL) 16.x
docker compose logs belanti-putri-backup | tail -20      # "Berhasil: /backups/daily/..."
ls -lh /DATA/AppData/belanti-putri/data/backups/daily/
docker exec belanti-putri-backup sh /scripts/verify-backup.sh   # "BACKUP VALID"
docker ps --format '{{.Names}} {{.Status}}' | grep -i immich    # Immich tetap berjalan seperti semula
curl -sI http://127.0.0.1:2283 | head -1                        # Immich tetap menjawab
```

Di browser (HP dan laptop): login, buat 1 kamar uji + penghuni uji, buat tagihan, catat pembayaran
sebagian, cetak kwitansi, unduh PDF, unduh laporan Excel, klik **Pengaturan → Unduh cadangan**.
Lalu hapus data uji (batalkan pembayaran/tagihan, penghuni uji bisa dihapus bila belum punya transaksi).

Uji restart: `sudo reboot` → setelah server menyala, `docker compose ps` harus kembali healthy tanpa
perintah apa pun.

## 8. Memperbarui aplikasi

```bash
cd /DATA/AppData/belanti-putri/app
docker exec belanti-putri-backup sh /scripts/backup.sh sebelum-update   # backup pengaman
# salin source versi baru (seperti bagian 2), JANGAN timpa .env
docker compose build belanti-putri-app
docker compose up -d belanti-putri-app       # migrasi database berjalan otomatis
docker compose logs -f belanti-putri-app
```

Bila versi baru bermasalah: kembalikan source lama, build ulang. Bila migrasi database sudah berjalan dan
harus dikembalikan, pulihkan dari backup `sebelum-update` (BACKUP_RESTORE.md).

## 9. Listrik padam & UPS

- PostgreSQL memakai *write-ahead log*: setelah listrik padam, database memulihkan dirinya sendiri saat
  menyala; transaksi yang sudah selesai tidak hilang. Pembayaran yang sedang diproses tepat saat padam
  dibatalkan seluruhnya (tidak setengah jadi) — cukup catat ulang.
- Setel BIOS server: **Restore on AC Power Loss = Power On**, agar server menyala sendiri saat listrik kembali.
- **Sangat disarankan memakai UPS** (600–1000 VA cukup untuk mini-PC/NAS + router). UPS mencegah kerusakan
  disk dan memberi waktu mati dengan rapi. Bila UPS punya kabel USB dan ZimaOS mendukung (NUT), atur
  agar server shutdown otomatis saat baterai tinggal ±30%.
- Router/modem ikut ke UPS agar akses Cloudflare tetap jalan.
- Backup yang terlewat karena server mati akan dibuat otomatis begitu server menyala lagi.
- Setelah padam lama, cek: `docker compose ps` dan `cat /DATA/AppData/belanti-putri/data/backups/status/last_success`.

## 10. Perintah sehari-hari & pemecahan masalah

| Keperluan | Perintah (di folder `app`) |
|---|---|
| Status | `docker compose ps` |
| Log aplikasi | `docker compose logs -f --tail=100 belanti-putri-app` |
| Restart aplikasi | `docker compose restart belanti-putri-app` |
| Hentikan semua (data tetap) | `docker compose stop` |
| Nyalakan lagi | `docker compose up -d` |
| Lupa kata sandi | `docker exec -it belanti-putri-app node /app/migrate/reset-password.mjs NAMA_PENGGUNA` |
| Daftar pengguna | `docker exec belanti-putri-app node /app/migrate/reset-password.mjs --list` |
| Backup manual | `docker exec belanti-putri-backup sh /scripts/backup.sh manual` |

| Masalah | Penyebab & solusi |
|---|---|
| `port is already allocated` | Port dipakai aplikasi lain → ganti `APP_PORT`, `docker compose up -d`. |
| Login berhasil tapi kembali ke halaman login | Membuka lewat `http://` padahal `COOKIE_SECURE=true` → pakai alamat `https://`. |
| *Invalid Server Actions request* | Isi `ALLOWED_ORIGINS` dengan hostname Cloudflare. |
| App terus restart, log "Migrasi gagal" | DB belum sehat / kata sandi DB tidak cocok dengan `.env` → `docker compose logs belanti-putri-db`. |
| "Terlalu banyak percobaan masuk" | Tunggu 15 menit, atau `docker compose restart belanti-putri-app`. |
| Backup container *unhealthy* | Backup terakhir > 26 jam → lihat `data/backups/status/last_error` dan log backup. |
| Build gagal kehabisan memori | Hentikan sementara aplikasi berat lain saat build, atau build di laptop lalu kirim image (`docker save`/`docker load`). |

Menghapus aplikasi ini saja (data tetap di `DATA_DIR`): `docker compose down` — tanpa `-v`.
