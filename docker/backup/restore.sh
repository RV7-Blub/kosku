#!/bin/sh
# Memulihkan database dari file backup — dengan aman:
#   1. menolak jalan bila aplikasi masih terhubung ke database,
#   2. meminta konfirmasi ketik "PULIHKAN",
#   3. membuat backup pengaman dari kondisi sekarang,
#   4. memulihkan ke database BARU dan memeriksanya,
#   5. baru menukar nama: database lama TIDAK dihapus, hanya diganti namanya
#      (bisa dikembalikan bila ternyata salah pilih file).
#
#   docker compose stop belanti-putri-app
#   docker exec -it belanti-putri-backup sh /scripts/restore.sh /backups/daily/NAMA.dump
#   docker compose start belanti-putri-app
set -eu

FILE="${1:-}"
if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "Pemakaian: sh /scripts/restore.sh /backups/daily/NAMA_FILE.dump"
  echo "Backup yang tersedia (terbaru di atas):"
  ls -1t /backups/daily/*.dump /backups/manual/*.dump /backups/monthly/*.dump 2>/dev/null | head -n 15 | sed 's/^/  /'
  exit 1
fi

TARGET="$PGDATABASE"
TS=$(date +%Y%m%d_%H%M%S)
NEW="${TARGET}_pulih_${TS}"
OLD="${TARGET}_lama_${TS}"
q() { psql --dbname=postgres -v ON_ERROR_STOP=1 -At -c "$1"; }

CONN=$(q "SELECT count(*) FROM pg_stat_activity WHERE datname = '$TARGET' AND pid <> pg_backend_pid()")
if [ "$CONN" != "0" ]; then
  echo "Aplikasi masih terhubung ke database ($CONN koneksi)."
  echo "Hentikan dulu dengan:  docker compose stop belanti-putri-app"
  exit 1
fi

echo "======================================================================"
echo " PEMULIHAN DATABASE"
echo " Dari file : $FILE"
echo " Database  : $TARGET"
echo " Semua perubahan SETELAH backup itu dibuat akan hilang dari aplikasi."
echo " (Kondisi sekarang tetap disimpan sebagai backup pengaman + database \"$OLD\".)"
echo "======================================================================"
printf 'Ketik PULIHKAN (huruf besar) untuk melanjutkan: '
read -r ANSWER
if [ "$ANSWER" != "PULIHKAN" ]; then
  echo "Dibatalkan. Tidak ada yang diubah."
  exit 1
fi

echo "[1/4] Membuat backup pengaman dari kondisi sekarang..."
sh /scripts/backup.sh sebelum-pulih

echo "[2/4] Memulihkan ke database baru \"$NEW\"..."
createdb "$NEW"
if ! pg_restore --no-owner --no-privileges --exit-on-error --dbname="$NEW" "$FILE"; then
  dropdb --if-exists "$NEW" || true
  echo "GAGAL memulihkan. Database aplikasi tidak diubah."
  exit 1
fi

echo "[3/4] Memeriksa hasil pemulihan..."
psql --dbname="$NEW" -v ON_ERROR_STOP=1 -At -c "SELECT 'kamar=' || count(*) FROM \"Room\"; SELECT 'tagihan=' || count(*) FROM \"Invoice\"; SELECT 'pembayaran=' || count(*) FROM \"Payment\";"

echo "[4/4] Menukar database..."
q "ALTER DATABASE \"$TARGET\" RENAME TO \"$OLD\";"
if ! q "ALTER DATABASE \"$NEW\" RENAME TO \"$TARGET\";"; then
  q "ALTER DATABASE \"$OLD\" RENAME TO \"$TARGET\";" || true
  echo "GAGAL menukar database. Kondisi dikembalikan seperti semula."
  exit 1
fi

echo
echo "SELESAI. Database sudah dipulihkan dari $FILE"
echo "Langkah berikutnya:"
echo "  1. docker compose start belanti-putri-app  lalu periksa datanya di aplikasi."
echo "  2. Bila sudah yakin benar, database lama boleh dihapus:"
echo "       docker exec belanti-putri-backup dropdb \"$OLD\""
echo "     Bila ternyata salah, lihat bagian 'Membatalkan pemulihan' di BACKUP_RESTORE.md."
