#!/bin/sh
# Penjadwal backup harian (proses utama container belanti-putri-backup).
# Setiap 10 menit memeriksa: sudah lewat BACKUP_HOUR dan backup hari ini belum ada → buat backup.
# Jadi bila server mati saat jam backup (listrik padam), backup dibuat begitu server menyala lagi.
set -u
trap 'echo "[backup-loop] berhenti"; exit 0' TERM INT

HOUR="${BACKUP_HOUR:-2}"
echo "[backup-loop] Backup harian setiap jam ${HOUR}:00 (${TZ:-UTC}), retensi ${RETENTION_DAYS:-30} hari."

until pg_isready -q; do
  echo "[backup-loop] menunggu database..."
  sleep 5 & wait $!
done

while true; do
  today=$(date +%F)
  now_h=$(date +%H | sed 's/^0//'); now_h=${now_h:-0}
  have_today=$(ls /backups/daily/belanti-putri_harian_"${today}"_*.dump 2>/dev/null | head -n 1)
  have_any=$(ls /backups/daily/*.dump 2>/dev/null | head -n 1)

  if [ -z "$have_today" ] && { [ "$now_h" -ge "$HOUR" ] || [ -z "$have_any" ]; }; then
    sh /scripts/backup.sh harian || echo "[backup-loop] backup gagal, dicoba lagi dalam 10 menit"
  fi
  sleep 600 & wait $!
done
